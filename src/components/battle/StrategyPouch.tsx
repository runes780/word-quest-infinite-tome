'use client';

import { useId, useMemo, useState } from 'react';
import { Backpack, ChevronDown, ChevronUp, Clock, Ear, Link2, NotebookPen, ScanSearch, Volume2, X, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { translations } from '@/lib/translations';
import type { Monster } from '@/store/gameStore';
import {
    availableStrategiesForQuestion,
    getLinguisticStrategy,
    strategyName,
    strategyOptionPool,
    strategyShortDesc,
    type LinguisticStrategyId,
    type LinguisticStrategyResult
} from '@/lib/data/linguisticStrategies';
import { isEliminatedOption } from './strategyElimination';

export interface StrategyPouchProps {
    question: Monster;
    language: 'en' | 'zh';
    t: (typeof translations)['en'];
    /** The feedback drawer owns the screen once an answer exists; the pouch steps back. */
    showResult: boolean;
    /** The latest tool payload, or `null` before any tool was opened. */
    strategyResult: LinguisticStrategyResult | null;
    /** Options crossed out by `eliminate-trap` on this question (exact option text). */
    eliminatedOptions: readonly string[];
    onUseStrategy: (strategyId: LinguisticStrategyId) => void;
    /** Speak one echo-read sentence. Omit to show each candidate as plain text instead. */
    onSpeakSentence?: (text: string) => void;
}

const STRATEGY_ICON: Record<LinguisticStrategyId, LucideIcon> = {
    'time-lens': Clock,
    'subject-link': Link2,
    'eliminate-trap': ScanSearch,
    'echo-read': Ear
};

/** The engine refuses to cross out an option once fewer than three remain (two must always be left). */
const MIN_OPTIONS_TO_ELIMINATE = 3;

const BUTTON_BASE = 'inline-flex min-h-[44px] min-w-[44px] w-full items-center gap-2 rounded-xl border-2 px-3 py-2 text-left transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:w-auto';

/**
 * Strategy Pouch (语言策略袋) · Pedagogy V2 / P06.
 *
 * A calm, at-most-three-tool bar offered BEFORE answering. Every tool is a transferable
 * English-learning habit, every tool counts as a guided clue (`hintUsed` → `supported`
 * evidence, recorded by the battle flow), and nothing here prints the answer: the P05 engine
 * owns the leak guard, and this component only renders what it returns. The standard hint
 * button stays available independently in the panel header.
 *
 * Accessibility: every control is a real `<button>` of at least 44×44px, the bar and the
 * result callout are labelled regions, nothing is conveyed by colour alone (struck-through
 * options also carry a text label), and there is no animation beyond colour transitions,
 * which are disabled under `prefers-reduced-motion`.
 */
export function StrategyPouch({
    question,
    language,
    t,
    showResult,
    strategyResult,
    eliminatedOptions,
    onUseStrategy,
    onSpeakSentence
}: StrategyPouchProps) {
    const copy = t.battle.strategyPouch;
    const pouchId = useId();
    const strategies = useMemo(() => availableStrategiesForQuestion(question), [question]);
    const optionPool = useMemo(() => strategyOptionPool(question), [question]);
    const remainingOptions = optionPool
        ? optionPool.options.filter((option) => !isEliminatedOption(option, eliminatedOptions)).length
        : 0;
    const eliminateExhausted = remainingOptions < MIN_OPTIONS_TO_ELIMINATE;
    const activeStrategyId = strategyResult?.strategyId ?? null;
    const [manualOpen, setManualOpen] = useState(false);

    // Reset disclosure to calmly collapsed whenever the learner moves to a new question
    // (previous-props pattern, no effect), so every new item invites independent retrieval first.
    const [seenQuestionId, setSeenQuestionId] = useState(question.id);
    if (seenQuestionId !== question.id) {
        setSeenQuestionId(question.id);
        setManualOpen(false);
    }

    const isExpanded = manualOpen || strategyResult !== null || eliminatedOptions.length > 0;
    const toggleActionLabel = isExpanded
        ? copy.closeTools
        : copy.openTools.replace('{count}', String(strategies.length));

    // Nothing honest to offer for this item (e.g. sentence-build): no pouch at all.
    if (strategies.length === 0 || showResult) return null;

    return (
        <section
            id={pouchId}
            aria-labelledby={`${pouchId}-title`}
            data-testid="strategy-pouch"
            data-strategy-count={strategies.length}
            data-expanded={isExpanded ? 'true' : 'false'}
            className="mt-5 rounded-2xl border border-border/80 bg-secondary/35 p-3 sm:p-4"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p
                    id={`${pouchId}-title`}
                    className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-black uppercase tracking-wide text-primary"
                >
                    <Backpack className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{copy.title}</span>
                    <span aria-hidden="true">·</span>
                    <span lang={language === 'zh' ? 'en' : 'zh'}>{copy.titleAlt}</span>
                </p>

                <button
                    type="button"
                    data-testid="strategy-pouch-toggle"
                    aria-expanded={isExpanded}
                    aria-controls={isExpanded ? `${pouchId}-tools` : undefined}
                    onClick={() => setManualOpen((previous) => !previous)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-bold text-foreground transition-colors hover:border-primary hover:bg-primary/10 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                    <span>{toggleActionLabel}</span>
                    {isExpanded
                        ? <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                        : <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />}
                </button>
            </div>

            <p className="mt-2 text-xs leading-relaxed text-secondary-foreground" data-testid="strategy-pouch-note">
                {copy.note}
            </p>

            {isExpanded && (
                <div id={`${pouchId}-tools`} className="mt-3">
                    {/* Phones: one calm full-width row per tool (no ragged wrap); wider screens: a single wrapping row. */}
                    <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:gap-2">
                        {strategies.map((definition) => {
                            const Icon = STRATEGY_ICON[definition.id];
                            const exhausted = definition.id === 'eliminate-trap' && eliminateExhausted;
                            const descriptionId = `${pouchId}-${definition.id}-desc`;
                            const name = strategyName(definition, language);
                            const altName = language === 'zh' ? definition.name : definition.nameZh;
                            return (
                                <button
                                    key={definition.id}
                                    type="button"
                                    data-testid={`strategy-btn-${definition.id}`}
                                    aria-label={`${name} ${altName}`}
                                    aria-pressed={activeStrategyId === definition.id}
                                    aria-describedby={descriptionId}
                                    disabled={exhausted}
                                    onClick={() => onUseStrategy(definition.id)}
                                    className={cn(
                                        BUTTON_BASE,
                                        activeStrategyId === definition.id
                                            ? 'border-primary bg-primary/15 text-primary'
                                            : 'border-border bg-card text-foreground hover:border-primary hover:bg-primary/10',
                                        exhausted && 'cursor-not-allowed opacity-60'
                                    )}
                                >
                                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                                    <span className="flex min-w-0 flex-col leading-tight" aria-hidden="true">
                                        <span className="text-sm font-bold">{name}</span>
                                        <span lang={language === 'zh' ? 'en' : 'zh'} className="text-[11px] font-semibold text-secondary-foreground">
                                            {altName}
                                        </span>
                                    </span>
                                    <span id={descriptionId} className="sr-only">
                                        {strategyShortDesc(definition, language)}
                                        {exhausted ? ` ${copy.eliminateExhausted}` : ''}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    {strategyResult && (
                        <StrategyResultCallout
                            pouchId={pouchId}
                            result={strategyResult}
                            language={language}
                            t={t}
                            onSpeakSentence={onSpeakSentence}
                        />
                    )}
                </div>
            )}
        </section>
    );
}

interface StrategyResultCalloutProps {
    pouchId: string;
    result: LinguisticStrategyResult;
    language: 'en' | 'zh';
    t: (typeof translations)['en'];
    onSpeakSentence?: (text: string) => void;
}

/** The open tool's leak-free payload: clue pills, the crossed-out option, or the echo-read candidates, plus the paper-test habit. */
function StrategyResultCallout({ pouchId, result, language, t, onSpeakSentence }: StrategyResultCalloutProps) {
    const copy = t.battle.strategyPouch;
    const definition = getLinguisticStrategy(result.strategyId);
    const Icon = definition ? STRATEGY_ICON[definition.id] : ScanSearch;
    const title = definition ? strategyName(definition, language) : result.strategyId;
    const clues = result.strategyId === 'time-lens' || result.strategyId === 'subject-link' ? result.clues : [];
    const elimination = result.strategyId === 'eliminate-trap' ? result : null;
    const echoRead = result.strategyId === 'echo-read' ? result : null;
    // `eliminate-trap` carries a `reason` instead of a `message`; every other tool has one.
    const message = result.strategyId === 'eliminate-trap' ? null : result.message;

    return (
        <div
            role="region"
            aria-labelledby={`${pouchId}-result-title`}
            aria-live="polite"
            id={`${pouchId}-result`}
            data-testid="strategy-result"
            data-strategy-id={result.strategyId}
            className="mt-3 rounded-xl border border-border bg-background/85 p-3"
        >
            <p
                id={`${pouchId}-result-title`}
                className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-primary"
            >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {title}
            </p>

            {clues.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={copy.clueLabel}>
                    {clues.map((clue, index) => (
                        <li
                            key={`${clue}-${index}`}
                            data-testid="strategy-clue"
                            className="rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-sm font-bold text-primary"
                        >
                            {clue}
                        </li>
                    ))}
                </ul>
            )}

            {elimination && (
                <p className="mt-2 flex flex-wrap items-center gap-2">
                    <span
                        data-testid="strategy-eliminated-option"
                        className="rounded-lg border border-border bg-secondary px-2.5 py-1 text-base font-semibold text-foreground line-through decoration-2 decoration-foreground"
                    >
                        {elimination.eliminatedOption}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-black uppercase tracking-wide text-secondary-foreground">
                        <X className="h-3 w-3" aria-hidden="true" />
                        {copy.eliminatedLabel}
                    </span>
                </p>
            )}

            <p className="mt-2 break-words text-sm font-medium leading-relaxed text-foreground" data-testid="strategy-message">
                {elimination
                    ? (
                        <>
                            <span className="font-black">{copy.eliminatedReasonLabel}: </span>
                            {elimination.reason}
                        </>
                    )
                    : message}
            </p>

            {echoRead && (
                <div className="mt-2">
                    {!onSpeakSentence && (
                        <p className="mb-1.5 text-xs font-bold text-secondary-foreground">{copy.echoReadLabel}</p>
                    )}
                    {/* Every candidate gets the identical control in display order: nothing flags the answer. */}
                    <ul className="flex flex-col gap-2" aria-label={copy.echoLabel}>
                        {echoRead.candidates.map((candidate, index) => (
                            <li key={`${candidate.option}-${index}`} className="min-w-0">
                                {onSpeakSentence ? (
                                    <button
                                        type="button"
                                        data-testid={`echo-read-candidate-${index}`}
                                        aria-label={`${copy.listenLabel}: ${candidate.spokenSentence}`}
                                        onClick={() => onSpeakSentence(candidate.spokenSentence)}
                                        className="flex min-h-[44px] w-full items-center gap-2 rounded-xl border-2 border-border bg-card px-3 py-2 text-left text-sm font-semibold leading-snug text-foreground transition-colors motion-reduce:transition-none hover:border-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                                    >
                                        <Volume2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                                        <span className="min-w-0 break-words">{candidate.spokenSentence}</span>
                                    </button>
                                ) : (
                                    <p
                                        data-testid={`echo-read-candidate-${index}`}
                                        className="flex min-h-[44px] items-center rounded-xl border border-border bg-card px-3 py-2 text-sm leading-snug text-foreground"
                                    >
                                        {candidate.spokenSentence}
                                    </p>
                                )}
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            <p className="mt-2 flex items-start gap-2 text-xs leading-relaxed text-secondary-foreground" data-testid="strategy-habit">
                <NotebookPen className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                    <span className="font-black uppercase tracking-wide">{copy.habitLabel}: </span>
                    {result.habit}
                </span>
            </p>
        </div>
    );
}
