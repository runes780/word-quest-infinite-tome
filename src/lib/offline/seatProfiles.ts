/**
 * Anonymous Local Seats · Classroom Ecosystem V4 / R04.
 *
 * In a real classroom (or a home with several children) two to five learners share one tablet or
 * Chromebook. Without isolated local seats, learner B's answers mix into learner A's FSRS memory
 * schedule, Story Codex seals, Mistake Casebook and Guardian Dashboard. This module is the pure,
 * dependency-free registry that lets the desk offer a handful of **anonymous device slots** instead:
 *
 * - a fixed, curated, bilingual catalog of six seats. Each seat is nothing but a stable id, a badge
 *   letter, an animal glyph and two labels. There is deliberately **no free-text field of any kind**
 *   (no "student name", note, colour picker, avatar upload), so a real name can never be stored:
 *   privacy by construction, in line with `docs/PRIVACY_AND_AI_SAFETY.md`.
 * - `seat-default` is the seat every existing installation has always used. Its database is the
 *   legacy `WordQuestDB` and its learner-scoped localStorage keys keep their legacy names, so the
 *   upgrade is 100% backward compatible: existing users, backups and E2E tests see no change.
 * - every other seat gets its own IndexedDB database (`WordQuestDB__<seatId>`) and its own
 *   localStorage namespace (`<baseKey>::<seatId>`); `src/db/schema.ts` switches between databases.
 *
 * Nothing here reads or writes learning data, touches Dexie, or needs `window` to exist.
 */

export const LOCAL_SEAT_IDS = [
    'seat-default',
    'seat-owl',
    'seat-fox',
    'seat-otter',
    'seat-robin',
    'seat-turtle'
] as const;

export type LocalSeatId = typeof LOCAL_SEAT_IDS[number];

/**
 * The complete shape of a seat. Frozen at start-up and intentionally tiny: `id`, `badge`, `glyph`,
 * `label` and the derived `dbName` are the only fields, so the type system itself forbids PII.
 */
export interface LocalSeatProfile {
    readonly id: LocalSeatId;
    /** Single capital letter shown on the seat tile ("A" … "F"). Never a name. */
    readonly badge: string;
    /** Animal glyph shown on the desk pill and the seat tile. */
    readonly glyph: string;
    readonly label: {
        readonly en: string;
        readonly zh: string;
    };
    /** IndexedDB database name this seat owns (`WordQuestDB` for the default seat). */
    readonly dbName: string;
}

export const DEFAULT_SEAT_ID: LocalSeatId = 'seat-default';

/** localStorage key holding the seat this device is currently showing (a seat id, never a name). */
export const ACTIVE_SEAT_STORAGE_KEY = 'word-quest-active-seat';

/** The legacy, pre-seats database name. Every other seat is `<DEFAULT_SEAT_DATABASE_NAME>__<seatId>`. */
export const DEFAULT_SEAT_DATABASE_NAME = 'WordQuestDB';
export const SEAT_DATABASE_NAME_SEPARATOR = '__';
const SEAT_STORAGE_KEY_SEPARATOR = '::';

function defineSeat(
    id: LocalSeatId,
    badge: string,
    glyph: string,
    en: string,
    zh: string
): LocalSeatProfile {
    return Object.freeze({
        id,
        badge,
        glyph,
        label: Object.freeze({ en, zh }),
        dbName: id === DEFAULT_SEAT_ID ? DEFAULT_SEAT_DATABASE_NAME : `${DEFAULT_SEAT_DATABASE_NAME}${SEAT_DATABASE_NAME_SEPARATOR}${id}`
    });
}

/** The fixed catalog, in display order. `seat-default` is always first. */
export const LOCAL_SEAT_PROFILES: readonly LocalSeatProfile[] = Object.freeze([
    defineSeat('seat-default', 'A', '📖', 'Default Desk', '默认书桌'),
    defineSeat('seat-owl', 'B', '🦉', 'Owl Seat', '猫头鹰席位'),
    defineSeat('seat-fox', 'C', '🦊', 'Fox Seat', '狐狸席位'),
    defineSeat('seat-otter', 'D', '🦦', 'Otter Seat', '水獭席位'),
    defineSeat('seat-robin', 'E', '🐦', 'Robin Seat', '知更鸟席位'),
    defineSeat('seat-turtle', 'F', '🐢', 'Turtle Seat', '海龟席位')
]);

/**
 * Every localStorage key that holds learner data (as opposed to app settings). Each reader/writer
 * stores under `scopedSeatStorageKey(baseKey, getActiveSeatId())`, and "Clear This Seat" removes
 * exactly these keys for the active seat. `word-quest-settings` (API key, language, theme) and
 * `word-quest-active-seat` are deliberately absent: a seat reset never touches them.
 */
export const LEARNER_SCOPED_STORAGE_KEYS: readonly string[] = Object.freeze([
    // `src/components/DailyChallenge.tsx` – daily warm-up stats
    'word-quest-daily-challenge',
    // `src/store/modules/sessionRecovery.ts` – saved battle session snapshot
    'word-quest-game-state',
    // `src/lib/data/learningRunPersistence.ts` – learning-run snapshot
    'word-quest-learning-run',
    // `src/store/modules/revengeQueue.ts` – revenge queue
    'word-quest-revenge',
    // `src/components/AchievementSystem.tsx` – unlocked achievement ids and achievement stats
    'word-quest-achievements',
    'word-quest-achievement-stats',
    // `src/lib/data/tomeMyPages.ts` – learner's private co-authored Page 6 endings (Living Tome V6.3)
    'word-quest-tome-my-pages'
]);

const PROFILE_BY_ID: ReadonlyMap<LocalSeatId, LocalSeatProfile> = new Map(
    LOCAL_SEAT_PROFILES.map((profile) => [profile.id, profile] as const)
);
const DEFAULT_SEAT_PROFILE: LocalSeatProfile = PROFILE_BY_ID.get(DEFAULT_SEAT_ID)!;

export function isValidSeatId(value: unknown): value is LocalSeatId {
    return typeof value === 'string' && PROFILE_BY_ID.has(value as LocalSeatId);
}

/** Always resolves to a profile: unknown, empty or null ids fall back to the default desk. */
export function getSeatProfile(seatId?: string | null): LocalSeatProfile {
    return (typeof seatId === 'string' ? PROFILE_BY_ID.get(seatId as LocalSeatId) : undefined) ?? DEFAULT_SEAT_PROFILE;
}

/** `WordQuestDB` for the default seat (legacy name), `WordQuestDB__<seatId>` for any other seat. */
export function getSeatDatabaseName(seatId?: string | null): string {
    return getSeatProfile(seatId).dbName;
}

/**
 * The localStorage key a learner-scoped value lives under for a seat.
 * The default seat keeps the legacy key verbatim (backward compatible); any other seat gets
 * `baseKey::seatId`. An unknown seat id is treated as the default seat so a corrupted value can
 * never invent a new namespace.
 */
export function scopedSeatStorageKey(baseKey: string, seatId?: string | null): string {
    if (typeof seatId !== 'string' || !isValidSeatId(seatId) || seatId === DEFAULT_SEAT_ID) return baseKey;
    return `${baseKey}${SEAT_STORAGE_KEY_SEPARATOR}${seatId}`;
}

// --- Active seat ----------------------------------------------------------------------------------------------
//
// `getActiveSeatId()` is the one in-memory answer to "which seat is this desk showing". It is a lazy
// mirror of `readStoredSeatId()` so the localStorage readers never have to parse storage on every
// access, and so every reader, the Dexie proxy in `src/db/schema.ts` and the seat pill always agree
// inside one tab. Only `switchActiveSeat()` (the single writer, in `src/db/schema.ts`) changes the
// mirror through `setActiveSeatId()`; a desk reload re-hydrates it from storage.

let activeSeatId: LocalSeatId | null = null;

export function getActiveSeatId(): LocalSeatId {
    if (activeSeatId === null) activeSeatId = readStoredSeatId();
    return activeSeatId;
}

/** Internal to the seat switch. Callers must have validated the id and must persist it themselves. */
export function setActiveSeatId(seatId: LocalSeatId): void {
    if (isValidSeatId(seatId)) activeSeatId = seatId;
}

/** Reads the stored seat id. SSR, private mode, corrupted or missing values all fall back to the default desk. */
export function readStoredSeatId(): LocalSeatId {
    if (typeof window === 'undefined') return DEFAULT_SEAT_ID;
    try {
        const raw = window.localStorage.getItem(ACTIVE_SEAT_STORAGE_KEY);
        return isValidSeatId(raw) ? raw : DEFAULT_SEAT_ID;
    } catch {
        return DEFAULT_SEAT_ID;
    }
}

/** Persists the seat id. Never throws (private mode, quota): the in-memory mirror still changes. */
export function writeStoredSeatId(seatId: LocalSeatId): void {
    if (typeof window === 'undefined' || !isValidSeatId(seatId)) return;
    try {
        window.localStorage.setItem(ACTIVE_SEAT_STORAGE_KEY, seatId);
    } catch (error) {
        console.error('[Seats] Failed to persist the active seat:', error);
    }
}

/**
 * Removes every learner-scoped localStorage key that belongs to one seat and returns the keys that
 * were removed. App settings (`word-quest-settings`) and the active seat marker are never touched,
 * and no other seat's namespace is either. Never throws.
 */
export function clearLearnerStorageForSeat(seatId?: string | null): string[] {
    if (typeof window === 'undefined') return [];
    const removed: string[] = [];
    for (const baseKey of LEARNER_SCOPED_STORAGE_KEYS) {
        const key = scopedSeatStorageKey(baseKey, seatId);
        try {
            if (window.localStorage.getItem(key) !== null) {
                window.localStorage.removeItem(key);
                removed.push(key);
            }
        } catch (error) {
            console.error(`[Seats] Failed to clear ${key}:`, error);
        }
    }
    return removed;
}
