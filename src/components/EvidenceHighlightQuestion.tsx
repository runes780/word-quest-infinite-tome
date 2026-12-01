'use client';

import { useId, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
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

    // Reset discovery progress when the host reuses this instance for a different
    // passage. Done during render (the React-documented "previous props" pattern)
    // so the first paint for the new passage is already clean, with no effect.
    const [seenPassageKey, setSeenPassageKey] = useState(passageKey);
    if (seenPassageKey !== passageKey) {
        setSeenPassageKey(passageKey);
        setFound(new Set());
        setMissIndex(null);
        setRevealed(false);
    }

    const unlocked = showResult || revealed || found.size > 0;

    const isVerified = (index: number) => (showResult || revealed) ? proofSet.has(index) : found.has(index);
    const isCandidate = (index: number) => !isVerified(index) && (scaffoldSet?.has(index) ?? false);
    const isMiss = (index: number) => missIndex === index && !isVerified(index);

    const handleSegment = (index: number) => {
        if (showResult) return;
        if (proofSet.has(index)) {
            setMissIndex(null);
            setFound((previous) => new Set(previous).add(index));
        } else {
            setMissIndex(index);
        }
    };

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

                <div className="mt-3 flex flex-col gap-2" role="group" aria-label={copy.title}>
                    {payload.passageSegments.map((segment, index) => {
                        const verified = isVerified(index);
                        const candidate = isCandidate(index);
                        const miss = isMiss(index);
                        return (
                            <button
                                key={`${passageKey}:${index}`}
                                type="button"
                                data-testid={`evidence-segment-${index}`}
                                aria-pressed={verified}
                                disabled={showResult}
                                onClick={() => handleSegment(index)}
                                className={cn(
                                    'flex min-h-[44px] w-full items-start gap-2 rounded-xl border-2 px-3 py-2 text-left text-sm font-medium leading-relaxed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                                    verified && 'border-emerald-500 bg-emerald-500/10 text-foreground',
                                    candidate && 'border-dashed border-amber-500 bg-amber-500/5',
                                    miss && !verified && 'border-border bg-secondary/70 text-muted-foreground',
                                    !verified && !candidate && !miss && 'border-border bg-card hover:border-primary hover:bg-primary/5',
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
