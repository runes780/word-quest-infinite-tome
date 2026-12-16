import {
    LEARNING_RUN_VERSION,
    isLearningRunState,
    type LearningRunState
} from './learningRunEngine';
import { getActiveSeatId, scopedSeatStorageKey } from '@/lib/offline/seatProfiles';

/** Base key; the active anonymous seat scopes it (R04) while the default seat keeps this exact name. */
export const LEARNING_RUN_STORAGE_KEY = 'word-quest-learning-run';
export const LEARNING_RUN_SNAPSHOT_FORMAT = 'word-quest-learning-run-snapshot';
export const LEARNING_RUN_SNAPSHOT_TTL_MS = 24 * 60 * 60 * 1000;

interface LearningRunSnapshot {
    format: typeof LEARNING_RUN_SNAPSHOT_FORMAT;
    version: typeof LEARNING_RUN_VERSION;
    savedAt: number;
    state: LearningRunState;
}

export function saveLearningRunSnapshot(state: LearningRunState, now = Date.now()): void {
    if (typeof window === 'undefined') return;
    if (state.phase === 'abandoned') {
        clearLearningRunSnapshot();
        return;
    }
    if (!Number.isSafeInteger(now) || now < 0 || !isLearningRunState(state)) {
        console.error('[LearningRun] Refused to save an invalid local run snapshot.');
        return;
    }
    const snapshot: LearningRunSnapshot = {
        format: LEARNING_RUN_SNAPSHOT_FORMAT,
        version: LEARNING_RUN_VERSION,
        savedAt: now,
        state: {
            ...state,
            updatedAt: now
        }
    };
    try {
        window.localStorage.setItem(scopedSeatStorageKey(LEARNING_RUN_STORAGE_KEY, getActiveSeatId()), JSON.stringify(snapshot));
    } catch (error) {
        console.error('[LearningRun] Failed to save local run snapshot:', error);
    }
}

export function loadLearningRunSnapshot(now = Date.now()): LearningRunState | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = window.localStorage.getItem(scopedSeatStorageKey(LEARNING_RUN_STORAGE_KEY, getActiveSeatId()));
        if (!raw) return null;
        const snapshot = JSON.parse(raw) as Partial<LearningRunSnapshot>;
        if (snapshot.format !== LEARNING_RUN_SNAPSHOT_FORMAT ||
            snapshot.version !== LEARNING_RUN_VERSION ||
            !Number.isFinite(snapshot.savedAt) ||
            !isLearningRunState(snapshot.state) ||
            snapshot.state.updatedAt !== snapshot.savedAt) {
            clearLearningRunSnapshot();
            return null;
        }
        if (now - Number(snapshot.savedAt) > LEARNING_RUN_SNAPSHOT_TTL_MS ||
            Number(snapshot.savedAt) > now + 60_000 ||
            snapshot.state.phase === 'abandoned') {
            clearLearningRunSnapshot();
            return null;
        }
        return snapshot.state;
    } catch {
        clearLearningRunSnapshot();
        return null;
    }
}

export function clearLearningRunSnapshot(): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.removeItem(scopedSeatStorageKey(LEARNING_RUN_STORAGE_KEY, getActiveSeatId()));
    } catch (error) {
        console.error('[LearningRun] Failed to clear local run snapshot:', error);
    }
}
