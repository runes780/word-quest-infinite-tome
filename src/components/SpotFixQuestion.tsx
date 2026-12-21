'use client';

import { useId, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Bug, Check, Lightbulb, Wrench, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { translations } from '@/lib/translations';
import type { SpotFixPayload } from '@/lib/data/questionInteractions';
import { getGremlin, gremlinName, type UiLanguage } from '@/lib/data/gremlins';
import { isEliminatedOption } from '@/components/battle/strategyElimination';
import { digitKeyToIndex } from '@/lib/keyboardShortcuts';
import { useMechanicKeyboardShortcuts } from '@/components/useMechanicKeyboardShortcuts';

interface SpotFixQuestionProps {
    payload: SpotFixPayload;
    t: (typeof translations)['en'];
    /** UI language for the Gremlin badge name from the registry. */
    language?: UiLanguage;
    /** When >= 2 and `clueIndex` is set, the grammar cue word gets a friendly "Clue!" badge. */
    supportLevel?: number;
    showResult: boolean;
    /** The store's verdict, so the component stays consistent with the feedback drawer. */
    isCorrect: boolean;
    /**
     * Fix chosen. `correct` is decided by matching `correctFix` case-insensitively so
     * the attempt flows through the existing typing-answer pipeline unchanged. In free-input
     * mode the typed text is the fix, so a typed trap (`goed`) still reaches the diagnostic
     * distractor coaching.
     */
    onAnswer: (correct: boolean, chosenFix: string) => void;
    /**
     * Fix options crossed out by the Strategy Pouch's `eliminate-trap` (P06). Matching options are
     * struck through, disabled, and labelled in words; the correct fix is never among them.
     */
    eliminatedOptions?: readonly string[];
    /**
     * Free-production ladder (P10). Invoked exactly once when the learner asks to see the choices
     * instead of typing the fix; the host records it as hint use so the attempt honestly becomes
     * `supported` evidence. Never invoked by answering.
     */
    onRevealOptions?: () => void;
}

function normalize(value: string): string {
    return value.trim().toLowerCase();
}

/** Registry name with a readable fallback for ids the Gremlin registry does not know. */
function gremlinDisplayName(gremlinId: string, language: UiLanguage): string {
    const profile = getGremlin(gremlinId);
    if (profile) return gremlinName(profile, language);
    return gremlinId
        .split('-')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
}

/**
 * "Spot & Fix the Bug" (Misconception Gremlin catcher).
 *
 * Step 1 – the learner taps the token they think is wrong. A miss only produces
 * warm feedback; tapping `bugIndex` opens Step 2.
 * Step 2 – the learner fixes the bug, reported via `onAnswer(isCorrect, chosenFix)` →
 * `onTypingAnswer` → `answerQuestion` → `learningEvents`, so evidence strength, repair,
 * and rewards behave exactly as for any other productive answer. Two rungs:
 *   - by default the learner picks the fix from `fixOptions`;
 *   - at `supportLevel === 0` with `allowFreeInput` (P10) Step 2 opens with a clean typing box
 *     so the fix is produced from memory (Bjork's generation effect). A calm "Show choices"
 *     button falls back to `fixOptions` and counts as a clue through `onRevealOptions`; a
 *     Strategy Pouch `eliminate-trap` switches to the choices too, so the crossed-out option
 *     is actually visible.
 * Result  – the corrected sentence is shown with the fixed token highlighted and
 * the grammar cue underlined.
 *
 * Keyboard (R08): `1`..`9` tap the matching word in Step 1 and, when the choices are shown, pick
 * the matching fix in Step 2. A crossed-out option stays untouchable, exactly as its button is
 * disabled. In free-input mode the typing box owns the keyboard and digits are never hijacked.
 */
export function SpotFixQuestion({
    payload,
    t,
    language = 'en',
    supportLevel,
    showResult,
    isCorrect,
    onAnswer,
    eliminatedOptions = [],
    onRevealOptions
}: SpotFixQuestionProps) {
    const copy = t.battle.interactions.spotFix;
    const strategyCopy = t.battle.strategyPouch;
    const reduceMotion = useReducedMotion();
    const feedbackId = useId();
    const freeInputId = useId();
    const freeHintId = useId();
    const startsInFreeInput = Boolean(payload.allowFreeInput && supportLevel === 0);
    const payloadKey = `${payload.tokens.join('\u0001')}\u0002${payload.bugIndex}\u0002${payload.correctFix}\u0002${startsInFreeInput ? 'free' : ''}`;

    const [phase, setPhase] = useState<'spot' | 'fix'>('spot');
    const [missIndex, setMissIndex] = useState<number | null>(null);
    const [chosenFix, setChosenFix] = useState<string | null>(null);
    const [freeInput, setFreeInput] = useState('');
    const [optionsRevealed, setOptionsRevealed] = useState(false);

    // Reset when the host reuses this instance for another sentence (previous-props pattern, no effect).
    const [seenPayloadKey, setSeenPayloadKey] = useState(payloadKey);
    if (seenPayloadKey !== payloadKey) {
        setSeenPayloadKey(payloadKey);
        setPhase('spot');
        setMissIndex(null);
        setChosenFix(null);
        setFreeInput('');
        setOptionsRevealed(false);
    }

    const showClueBadge = supportLevel !== undefined && supportLevel >= 2 && payload.clueIndex !== undefined;
    const answered = chosenFix !== null;
    const fixedPhase = phase === 'fix' || showResult;
    const showMiss = missIndex !== null && missIndex !== payload.bugIndex && !fixedPhase;
    // Free typing gives way to the choices once they are revealed, or as soon as `eliminate-trap`
    // crossed one out: the tool must be visibly effective, so the struck-through option is shown.
    const showFreeInput = startsInFreeInput && !optionsRevealed && eliminatedOptions.length === 0;

    const handleToken = (index: number) => {
        if (showResult || fixedPhase) return;
        if (index === payload.bugIndex) {
            setMissIndex(null);
            setPhase('fix');
        } else {
            setMissIndex(index);
        }
    };

    const handleFix = (option: string) => {
        if (showResult || answered) return;
        setChosenFix(option);
        onAnswer(normalize(option) === normalize(payload.correctFix), option);
    };

    const submitFreeInput = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const typed = freeInput.trim();
        if (!typed) return;
        handleFix(typed);
    };

    const revealOptions = () => {
        if (showResult || answered || !showFreeInput) return;
        setOptionsRevealed(true);
        onRevealOptions?.();
    };

    // The keyboard can only reach the first nine words or options, like the number row itself.
    const spotKeyCount = Math.min(payload.tokens.length, 9);
    const fixKeyCount = Math.min(payload.fixOptions.length, 9);

    useMechanicKeyboardShortcuts(!showResult && !answered, (event) => {
        if (!fixedPhase) {
            const tokenIndex = digitKeyToIndex(event.key, spotKeyCount, event);
            if (tokenIndex === null) return;
            event.preventDefault();
            handleToken(tokenIndex);
            return;
        }
        // Step 2 in free-input mode is a typing box: the learner's digits belong to their answer.
        if (showFreeInput) return;
        const optionIndex = digitKeyToIndex(event.key, fixKeyCount, event);
        if (optionIndex === null) return;
        const option = payload.fixOptions[optionIndex];
        if (isEliminatedOption(option, eliminatedOptions)) return;
        event.preventDefault();
        handleFix(option);
    });

    const feedbackText = showResult
        ? isCorrect
            ? copy.correctFix
            : `${copy.yourFix}: ${chosenFix ?? ''}`
        : fixedPhase
            ? copy.bugFound
            : showMiss
                ? copy.missFeedback
                : copy.instruction;

    return (
        <div className="space-y-4" data-testid="spot-fix" data-reduced-motion={reduceMotion ? 'true' : 'false'} data-gremlin-id={payload.gremlinId}>
            <div className="rounded-2xl border-2 border-amber-500/25 bg-amber-500/5 p-4">
                <p className="flex flex-wrap items-center gap-2 text-xs font-black uppercase tracking-wide text-amber-700 dark:text-amber-300">
                    <Bug className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {copy.title}
                    {payload.gremlinId && (
                        <span className="rounded-full border border-amber-500/50 bg-background/60 px-2 py-0.5 text-[11px] font-black uppercase tracking-wide">
                            {copy.gremlinTag}: {gremlinDisplayName(payload.gremlinId, language)}
                        </span>
                    )}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{copy.instruction}</p>

                {/* Step 1: tap the buggy token (hidden once the bug is caught and in the result state). */}
                {!fixedPhase && (
                    <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={copy.title}>
                        {payload.tokens.map((token, index) => {
                            const isMiss = showMiss && missIndex === index;
                            const isClue = showClueBadge && payload.clueIndex === index;
                            return (
                                <button
                                    key={`${payloadKey}:${index}`}
                                    type="button"
                                    data-testid={`spot-token-${index}`}
                                    data-reading-comfort="text"
                                    onClick={() => handleToken(index)}
                                    className={cn(
                                        'inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl border-2 px-3 py-2 text-base font-semibold leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2',
                                        isMiss
                                            ? 'border-border bg-secondary/70 text-muted-foreground line-through decoration-2 decoration-muted-foreground/50'
                                            : 'border-border bg-card hover:border-amber-500 hover:bg-amber-500/10'
                                    )}
                                >
                                    {token}
                                    {isClue && (
                                        <span
                                            className="ml-1 inline-flex items-center gap-1 rounded-full border border-amber-500/70 bg-amber-500/15 px-2 py-0.5 text-[11px] font-black uppercase tracking-wide text-amber-700 dark:text-amber-300"
                                            data-testid={`spot-clue-${index}`}
                                        >
                                            <Lightbulb className="h-3 w-3" aria-hidden="true" />
                                            {copy.clueBadge}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                )}

                {!showResult && !fixedPhase && (
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground" data-testid="spot-keyboard-hint">
                        {copy.keyboardSpotHint.replace('{total}', String(spotKeyCount))}
                    </p>
                )}

                {/* Step 2 (free production): type the fix from memory; choices are one honest click away. */}
                {fixedPhase && !showResult && showFreeInput && (
                    <form
                        noValidate
                        onSubmit={submitFreeInput}
                        className="mt-4 rounded-xl border border-border bg-background/60 p-3"
                        data-testid="spot-free-input-form"
                    >
                        <label htmlFor={freeInputId} className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-primary">
                            <Wrench className="h-4 w-4" aria-hidden="true" />
                            {copy.freeFixTitle}
                        </label>
                        <p id={freeHintId} className="mt-1 text-sm text-muted-foreground">{copy.freeFixInstruction}</p>
                        <input
                            id={freeInputId}
                            type="text"
                            name="spot-fix"
                            value={freeInput}
                            onChange={(event) => setFreeInput(event.target.value)}
                            autoComplete="off"
                            autoCapitalize="off"
                            spellCheck={false}
                            enterKeyHint="done"
                            aria-describedby={freeHintId}
                            autoFocus
                            disabled={answered}
                            data-testid="spot-free-input"
                            className="mt-2 min-h-[44px] w-full rounded-xl border-2 border-border bg-card px-4 py-2 text-base font-semibold text-foreground transition-colors focus:border-primary focus:bg-background focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60"
                        />
                        <div className="mt-3 flex flex-wrap gap-2">
                            <button
                                type="submit"
                                data-testid="spot-free-submit"
                                disabled={!freeInput.trim() || answered}
                                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm font-black uppercase tracking-wide text-primary-foreground shadow transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-default disabled:opacity-50"
                            >
                                <Check className="h-4 w-4" aria-hidden="true" />
                                {copy.freeSubmit}
                            </button>
                            <button
                                type="button"
                                data-testid="spot-reveal-options"
                                onClick={revealOptions}
                                disabled={answered}
                                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-amber-500/60 bg-amber-500/10 px-4 py-2 text-sm font-bold text-amber-800 transition-colors hover:bg-amber-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 disabled:cursor-default disabled:opacity-60 dark:text-amber-300"
                            >
                                <Lightbulb className="h-4 w-4" aria-hidden="true" />
                                {copy.revealOptions}
                            </button>
                        </div>
                    </form>
                )}

                {/* Step 2 (choices): pick the fix (also kept visible, disabled, after answering for context). */}
                {fixedPhase && !showResult && !showFreeInput && (
                    <div className="mt-4 rounded-xl border border-border bg-background/60 p-3" data-testid="spot-fix-options">
                        <p className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-primary">
                            <Wrench className="h-4 w-4" aria-hidden="true" />
                            {copy.fixTitle}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">{copy.fixInstruction}</p>
                        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={copy.fixTitle}>
                            {payload.fixOptions.map((option) => {
                                const eliminated = isEliminatedOption(option, eliminatedOptions);
                                return (
                                    <button
                                        key={option}
                                        type="button"
                                        data-testid={`spot-option-${option}`}
                                        data-eliminated={eliminated ? 'true' : undefined}
                                        data-reading-comfort="text"
                                        onClick={() => handleFix(option)}
                                        disabled={answered || eliminated}
                                        className={cn(
                                            'min-h-[44px] min-w-[44px] rounded-xl border-2 px-4 py-2 text-base font-semibold transition-colors hover:border-emerald-500 hover:bg-emerald-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 disabled:cursor-default disabled:opacity-70',
                                            eliminated
                                                ? 'border-border bg-secondary/70 text-foreground hover:border-border hover:bg-secondary/70'
                                                : 'border-border bg-card'
                                        )}
                                    >
                                        <span className={eliminated ? 'line-through decoration-2 decoration-foreground' : undefined}>{option}</span>
                                        {eliminated && (
                                            <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 align-middle text-[11px] font-black uppercase tracking-wide text-secondary-foreground">
                                                {strategyCopy.eliminatedLabel}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-muted-foreground" data-testid="spot-keyboard-hint">
                            {copy.keyboardFixHint.replace('{total}', String(fixKeyCount))}
                        </p>
                        {optionsRevealed && (
                            <p className="mt-2 text-xs leading-relaxed text-muted-foreground" data-testid="spot-options-revealed-note">
                                {copy.revealedNote}
                            </p>
                        )}
                    </div>
                )}

                <p
                    id={feedbackId}
                    role="status"
                    aria-live="polite"
                    aria-atomic="true"
                    data-testid="spot-feedback"
                    className={cn(
                        'mt-3 text-sm font-medium leading-relaxed',
                        showResult
                            ? isCorrect ? 'text-emerald-700 dark:text-emerald-300' : 'text-destructive'
                            : showMiss ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground'
                    )}
                >
                    {feedbackText}
                </p>
            </div>

            {/* Result: the corrected sentence with the fix highlighted and the cue underlined. */}
            {showResult && (
                <motion.div
                    initial={reduceMotion ? false : { y: 8, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    className="rounded-2xl border-2 border-emerald-500/30 bg-emerald-500/5 p-4"
                    data-testid="spot-result"
                >
                    <p className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                        {isCorrect ? <Check className="h-4 w-4" aria-hidden="true" /> : <XCircle className="h-4 w-4" aria-hidden="true" />}
                        {copy.fixedSentence}
                    </p>
                    <p className="mt-2 flex flex-wrap gap-1.5 text-lg font-semibold leading-relaxed">
                        {payload.tokens.map((token, index) => {
                            if (index === payload.bugIndex) {
                                return (
                                    <mark
                                        key={index}
                                        className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-300"
                                        data-testid="spot-fixed-token"
                                    >
                                        {payload.correctFix}
                                    </mark>
                                );
                            }
                            const isClue = payload.clueIndex === index;
                            return (
                                <span
                                    key={index}
                                    className={cn(isClue && 'underline decoration-amber-500 decoration-wavy decoration-2 underline-offset-4')}
                                    data-testid={isClue ? `spot-result-clue-${index}` : undefined}
                                >
                                    {token}
                                </span>
                            );
                        })}
                    </p>
                    {!isCorrect && chosenFix && (
                        <p className="mt-2 text-sm text-destructive" data-testid="spot-your-fix">
                            {copy.yourFix}: <span className="font-bold">{chosenFix}</span> · {copy.correctFix}: <span className="font-bold">{payload.correctFix}</span>
                        </p>
                    )}
                </motion.div>
            )}
        </div>
    );
}
