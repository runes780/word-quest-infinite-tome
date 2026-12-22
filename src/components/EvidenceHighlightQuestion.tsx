'use client';

import { useRef, useId, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { digitKeyToIndex, isActivatableTarget } from '@/lib/keyboardShortcuts';
import { useMechanicKeyboardShortcuts } from '@/components/useMechanicKeyboardShortcuts';
import type { translations } from '@/lib/translations';
import type { EvidenceHighlightPayload } from '@/lib/data/questionInteractions';

interface EvidenceHighlightQuestionProps {
    payload: EvidenceHighlightPayload;
    t: (typeof translations)['en'];
    /** When >= 2 and `scaffoldCandidateIndices` is set, candidate clues get an amber dashed badge. */
    supportLevel?: number;
    showResult: boolean;
    /** Parent hint visibility; the reveal request is only forwarded when the hint is not already shown. */
    showHint: boolean;
    /** Ask the parent to mark this attempt as supported (hint used) and reveal the proof. */
    onRevealClue: () => void;
    /** The standard answer choices, rendered only once a clue is found or revealed. */
    children: ReactNode;
}

/**
 * Step 1 of the "Evidence Highlight" mechanic: the learner taps passage
 * segments to locate the proof clue. Finding any evidence index unlocks the
 * answer choices (`children`), which complete the question through the normal
 * `onChoiceSelect` flow. Misses are never penalised; asking to see the clue is
 * honestly recorded as a hint so the evidence engine classifies the attempt as
 * supported.
 *
 * Keyboard (R08): `1`..`9` select a sentence (the focus ring marks it) and `Enter` confirms the
 * selection exactly like a tap, so a Chromebook learner never has to tab through the passage.
 * Selection alone never evaluates anything; confirming never reveals the clue.
 */
export function EvidenceHighlightQuestion({
    payload,
    t,
    supportLevel,
    showResult,
    showHint,
    onRevealClue,
    children
}: EvidenceHighlightQuestionProps) {
    const copy = t.battle.interactions.evidenceHighlight;
    const reduceMotion = useReducedMotion();
    const feedbackId = useId();
    const passageKey = payload.passageSegments.join('\u0001');
    const proofSet = new Set(payload.evidenceIndices);
    const scaffoldSet = supportLevel !== undefined && supportLevel >= 2 && payload.scaffoldCandidateIndices
        ? new Set(payload.scaffoldCandidateIndices)
        : null;

    const [found, setFound] = useState<Set<number>>(() => new Set());
    const [missIndex, setMissIndex] = useState<number | null>(null);
    const [revealed, setRevealed] = useState(false);
    // The sentence picked with a number key and awaiting Enter. Pointer taps never set it.
    const [keyboardSelected, setKeyboardSelected] = useState<number | null>(null);
    const segmentRefs = useRef<Array<HTMLButtonElement | null>>([]);

    // Reset discovery progress when the host reuses this instance for a different
    // passage. Done during render (the React-documented "previous props" pattern)
    // so the first paint for the new passage is already clean, with no effect.
    const [seenPassageKey, setSeenPassageKey] = useState(passageKey);
    if (seenPassageKey !== passageKey) {
        setSeenPassageKey(passageKey);
        setFound(new Set());
        setMissIndex(null);
        setRevealed(false);
        setKeyboardSelected(null);
    }

    const unlocked = showResult || revealed || found.size > 0;

    const isVerified = (index: number) => (showResult || revealed) ? proofSet.has(index) : found.has(index);
    const isCandidate = (index: number) => !isVerified(index) && (scaffoldSet?.has(index) ?? false);
    const isMiss = (index: number) => missIndex === index && !isVerified(index);
    // The keyboard can only reach the first nine sentences, like the number row itself.
    const keyCount = Math.min(payload.passageSegments.length, 9);

    const handleSegment = (index: number) => {
        if (showResult) return;
        setKeyboardSelected(null);
        if (proofSet.has(index)) {
            setMissIndex(null);
            setFound((previous) => new Set(previous).add(index));
        } else {
            setMissIndex(index);
        }
    };

    const selectSegment = (index: number) => {
        if (showResult) return;
        setKeyboardSelected(index);
        segmentRefs.current[index]?.focus();
    };

    const confirmSegment = () => {
        if (keyboardSelected === null) return;
        handleSegment(keyboardSelected);
    };

    useMechanicKeyboardShortcuts(!showResult, (event) => {
        const index = digitKeyToIndex(event.key, keyCount, event);
        if (index !== null) {
            event.preventDefault();
            selectSegment(index);
            return;
        }
        if (event.key !== 'Enter' || keyboardSelected === null) return;
        // Enter keeps its native meaning on every other control (the reveal button, a choice): only the
        // selected sentence itself, or a focus on nothing interactive, confirms the selection.
        const isSelectedSegment = event.target === segmentRefs.current[keyboardSelected];
        if (!isSelectedSegment && isActivatableTarget(event.target)) return;
        event.preventDefault();
        confirmSegment();
    });

    const handleReveal = () => {
        if (showResult || revealed) return;
        setRevealed(true);
        setMissIndex(null);
        if (!showHint) onRevealClue();
    };

    const feedbackText = showResult
        ? copy.proofLabel
        : revealed
            ? copy.revealedFeedback
            : missIndex !== null
                ? copy.missFeedback
                : found.size > 0
                    ? copy.foundFeedback
                    : copy.instruction;

    return (
        <div className="space-y-4" data-testid="evidence-highlight" data-reduced-motion={reduceMotion ? 'true' : 'false'}>
            <div className="rounded-2xl border-2 border-primary/15 bg-primary/5 p-4">
                <p className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-primary">
                    <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {copy.title}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{copy.instruction}</p>
                {!showResult && (
                    <p
                        className="mt-1 text-xs leading-relaxed text-muted-foreground"
                        data-testid="evidence-keyboard-hint"
                    >
                        {copy.keyboardHint.replace('{total}', String(keyCount))}
                    </p>
                )}

                <div className="mt-3 flex flex-col gap-2" role="group" aria-label={copy.title}>
                    {payload.passageSegments.map((segment, index) => {
                        const verified = isVerified(index);
                        const candidate = isCandidate(index);
                        const miss = isMiss(index);
                        const keyboardPick = keyboardSelected === index && !verified;
                        return (
                            <button
                                key={`${passageKey}:${index}`}
                                type="button"
                                data-testid={`evidence-segment-${index}`}
                                data-keyboard-selected={keyboardPick ? 'true' : undefined}
                                data-reading-comfort="text"
                                aria-pressed={verified}
                                disabled={showResult}
                                onClick={() => handleSegment(index)}
                                ref={(element) => {
                                    segmentRefs.current[index] = element;
                                }}
                                className={cn(
                                    'flex min-h-[44px] w-full items-start gap-2 rounded-xl border-2 px-3 py-2 text-left text-sm font-medium leading-relaxed transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                                    verified && 'border-emerald-500 border-l-4 bg-emerald-500/10 text-foreground shadow-card',
                                    candidate && 'border-dashed border-amber-500 bg-amber-500/5',
                                    miss && !verified && 'border-border bg-secondary/70 text-muted-foreground',
                                    keyboardPick && 'border-primary border-l-4 bg-primary/5 ring-2 ring-primary/40 ring-offset-2 ring-offset-background',
                                    !verified && !candidate && !miss && !keyboardPick && 'border-border bg-card shadow-card hover:border-primary hover:bg-primary/5',
                                    showResult && 'cursor-default'
                                )}
                            >
                                <span className="min-w-0 flex-1 break-words">{segment}</span>
                                {verified && (
                                    <motion.span
                                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-300"
                                        initial={reduceMotion ? false : { scale: 0.6, opacity: 0 }}
                                        animate={{ scale: 1, opacity: 1 }}
                                        data-testid={`evidence-verified-${index}`}
                                    >
                                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                        {copy.verifiedLabel}
                                    </motion.span>
                                )}
                                {candidate && (
                                    <span
                                        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-dashed border-amber-500/70 bg-background/60 px-2 py-0.5 text-xs font-black uppercase tracking-wide text-amber-700 dark:text-amber-300"
                                        data-testid={`evidence-candidate-${index}`}
                                    >
                                        <Search className="h-3.5 w-3.5" aria-hidden="true" />
                                        {copy.candidateBadge}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>

                <p
                    id={feedbackId}
                    role="status"
                    aria-live="polite"
                    aria-atomic="true"
                    data-testid="evidence-feedback"
                    className={cn(
                        'mt-3 text-sm font-medium leading-relaxed',
                        showResult || found.size > 0 || revealed
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : missIndex !== null
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-muted-foreground'
                    )}
                >
                    {feedbackText}
                    {!showResult && proofSet.size > 1 && (
                        <span className="ml-2 text-xs text-muted-foreground">
                            {copy.progress.replace('{found}', String(found.size)).replace('{total}', String(proofSet.size))}
                        </span>
                    )}
                </p>

                {!unlocked && (
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs leading-relaxed text-muted-foreground">{copy.lockedChoices}</p>
                        <button
                            type="button"
                            data-testid="evidence-reveal"
                            onClick={handleReveal}
                            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-amber-500/60 bg-amber-500/10 px-4 py-2 text-sm font-black text-amber-700 transition-colors hover:bg-amber-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 dark:text-amber-300"
                        >
                            <Search className="h-4 w-4" aria-hidden="true" />
                            {copy.revealClue}
                        </button>
                    </div>
                )}
            </div>

            {unlocked && (
                <div data-testid="evidence-choices" className="space-y-3">
                    {children}
                </div>
            )}
        </div>
    );
}
