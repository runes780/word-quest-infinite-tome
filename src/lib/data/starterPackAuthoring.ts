import type { DistractorFeedbackMap } from './distractorFeedback';

/**
 * Shared authoring primitives for the built-in starter chapters.
 *
 * `starterUnitPacks.ts` authors Chapters 2 and 3; `lanternMarketPack.ts` authors Chapter 4
 * (Pedagogy V3 / Q02) and is re-exported by `starterUnitPacks.ts`. Both build their items through
 * `buildReviewedUnitPack`, so the item shape and the leak-safe copy they share live here: neither
 * pack module has to import the other (which would be a module cycle at load time, while the packs
 * are validated at import).
 *
 * Authoring rules mirrored from the Golden Pack (see `starterUnitPacks.ts` for the full list):
 *  - A grammar-form stem never prints its answer (base form in parentheses, or a cue only).
 *  - Every hint avoids the answer; every explanation names the clue; every `sourceContextSpan`
 *    is the grounding sentence with the real answer for review and repair clozes.
 */

export interface StarterItem {
    id: string;
    type: 'vocab' | 'grammar' | 'reading';
    question: string;
    options: string[];
    correctAnswer: string;
    explanation: string;
    hint: string;
    skillTag: string;
    difficulty?: 'easy' | 'medium' | 'hard';
    questionMode: 'choice' | 'typing';
    learningObjectiveId: string;
    assessmentRole: 'practice' | 'delayed-probe' | 'transfer';
    reviewerStatus?: 'system-reviewed' | 'educator-approved' | 'educator-edited';
    supportLevel?: 0 | 1 | 2 | 3;
    sourceContextSpan: string;
    itemFamilyId: string;
    contextId: string;
    equivalenceGroup?: string;
    probeStage?: 'day-1' | 'day-7';
    transferDistance?: 'near' | 'far';
    gremlinId?: string;
    interactionPayload?: Record<string, unknown>;
    /** Diagnostic coaching keyed by each wrong option (never the correct answer). */
    distractorFeedback?: DistractorFeedbackMap;
}

/** Mechanic items keep a self-contained, leak-free standard stem. */
export const BUILD_INSTRUCTION = 'Choose the sentence that is built correctly.';
/** Irregular-verb scaffold: names the trap (no -ed) without ever printing the answer. */
export const IRREGULAR_PAST_HINT = 'Find the past-time word first. This verb does not take -ed.';

export const CREATED_AT = '2026-12-08T00:00:00.000Z';
