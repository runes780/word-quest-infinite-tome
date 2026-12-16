/**
 * @jest-environment node
 *
 * SSR safety of the anonymous seat registry (Classroom Ecosystem V4 / R04). `src/db/schema.ts`
 * imports the registry at module load and asks for the active seat while building the Dexie
 * instance, so a server prerender must get the default desk without touching `window`.
 */
import {
    DEFAULT_SEAT_ID,
    clearLearnerStorageForSeat,
    getActiveSeatId,
    getSeatDatabaseName,
    readStoredSeatId,
    scopedSeatStorageKey,
    setActiveSeatId,
    writeStoredSeatId
} from './seatProfiles';

describe('seatProfiles without a window (server render)', () => {
    test('there is no window in this environment', () => {
        expect(typeof window).toBe('undefined');
    });

    test('reads the default desk and never throws', () => {
        expect(readStoredSeatId()).toBe(DEFAULT_SEAT_ID);
        expect(getActiveSeatId()).toBe(DEFAULT_SEAT_ID);
        expect(getSeatDatabaseName(getActiveSeatId())).toBe('WordQuestDB');
    });

    test('writes are no-ops and clearing is an empty no-op', () => {
        expect(() => writeStoredSeatId('seat-owl')).not.toThrow();
        expect(() => setActiveSeatId('seat-owl')).not.toThrow();
        expect(clearLearnerStorageForSeat('seat-owl')).toEqual([]);
        // The in-memory mirror still answers, so pure key derivation works on the server too.
        expect(getActiveSeatId()).toBe('seat-owl');
        expect(scopedSeatStorageKey('word-quest-revenge', getActiveSeatId())).toBe('word-quest-revenge::seat-owl');
    });
});
