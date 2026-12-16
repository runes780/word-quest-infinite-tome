import type { Monster, RevengeEntry } from '@/store/types';
import { getActiveSeatId, scopedSeatStorageKey } from '@/lib/offline/seatProfiles';

// `distractorFeedback` rides along so a later revenge round can still name why the
// chosen trap tempted the learner; it is question content, never learner data.
// `RevengeEntry` is declared in `@/store/types` (it is part of `GameState`).
export type { RevengeEntry };

/** Base key; the active anonymous seat scopes it (R04) so siblings never share a revenge queue. */
const REVENGE_STORAGE_KEY = 'word-quest-revenge';

export const loadInitialRevengeQueue = (): RevengeEntry[] => {
    if (typeof window === 'undefined') return [];
    try {
        const raw = window.localStorage.getItem(scopedSeatStorageKey(REVENGE_STORAGE_KEY, getActiveSeatId()));
        if (!raw) return [];
        return JSON.parse(raw);
    } catch (error) {
        console.error('Failed to load revenge queue', error);
        return [];
    }
};

export const persistRevengeQueue = (entries: RevengeEntry[]) => {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(scopedSeatStorageKey(REVENGE_STORAGE_KEY, getActiveSeatId()), JSON.stringify(entries));
    } catch (error) {
        console.error('Failed to persist revenge queue', error);
    }
};

export const sanitizeForQueue = (question: Monster): RevengeEntry => ({
    id: Date.now(),
    type: question.type,
    question: question.question,
    options: question.options,
    correct_index: question.correct_index,
    explanation: question.explanation,
    hint: question.hint,
    skillTag: question.skillTag,
    difficulty: question.difficulty,
    questionMode: question.questionMode,
    correctAnswer: question.correctAnswer,
    sourceContextSpan: 'revenge',
    distractorFeedback: question.distractorFeedback
});
