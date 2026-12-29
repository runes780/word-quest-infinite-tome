import 'fake-indexeddb/auto';
import Dexie, { type Table } from 'dexie';
import {
    CURRENT_DB_SCHEMA_VERSION,
    LEARNING_EVIDENCE_UPDATED_EVENT,
    SEAT_CHANGED_EVENT,
    WordQuestDB,
    db,
    getActiveSeatId,
    resetActiveSeatData,
    switchActiveSeat,
    type HistoryRecord,
    type LocalSeatId
} from './db';
import {
    ACTIVE_SEAT_STORAGE_KEY,
    DEFAULT_SEAT_ID,
    LOCAL_SEAT_PROFILES,
    clearLearnerStorageForSeat,
    scopedSeatStorageKey,
    setActiveSeatId
} from '@/lib/offline/seatProfiles';
import { loadInitialRevengeQueue, persistRevengeQueue } from '@/store/modules/revengeQueue';
import { loadSavedGameStateSnapshot, saveGameStateSnapshot } from '@/store/modules/sessionRecovery';

/**
 * Seat isolation · Classroom Ecosystem V4 / R04.
 *
 * Seats add no schema version and no table. What they do add is a second dimension to every existing
 * persistence invariant, so this suite runs the real Dexie schema against `fake-indexeddb` and checks
 * three things: the v16 schema is exactly what it was, `db` is a transparent proxy that every
 * existing `import { db } from '@/db/db'` keeps working through, and switching or clearing a seat
 * touches that seat's database and localStorage namespace and nothing else.
 */

if (!globalThis.structuredClone) {
    globalThis.structuredClone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
}

/** The v16 store declarations, exactly as `src/db/schema.ts` declares them (no seat may change one). */
const EXPECTED_V16_STORES: Record<string, string> = {
    history: '++id, timestamp, score',
    mistakes: '++id, timestamp, questionId, skillTag',
    questionCache: '++id, contextHash, timestamp, used',
    fsrsCards: '++id, questionHash, due, state',
    playerProfile: '++id',
    learningEvents: '++id, timestamp, source, eventType, questionHash, skillTag, learningObjectiveId, causeTag',
    // Dexie lists tables in the order of the version that first declared them (skillMastery is v7, learningTasks v8).
    skillMastery: '++id, skillTag, state, score, updatedAt',
    learningTasks: '++id, taskId, metric, status, periodStart, periodEnd, updatedAt, [taskId+periodStart]',
    studyActionExecutions: '++id, actionId, dateKey, status, updatedAt, [actionId+dateKey]',
    guardianDashboardEvents: '++id, timestamp, eventType, dateKey',
    aiRequestMetrics: '++id, timestamp, provider, model, outcome, isFreeModel',
    sessionRecoveryEvents: '++id, timestamp, eventType, hasSave',
    objectiveMastery: '++id, objectiveId, state, score, updatedAt, nextReviewAt',
    practicePlanRuns: '++id, planId, dateKey, status, updatedAt, [planId+dateKey]',
    contentReviews: '++id, &contentKey, status, sourceType, updatedAt'
};

const OWL_DB = 'WordQuestDB__seat-owl';

/** Dexie's own store string for a live table (primary key first, then indexes), as it was declared. */
const storeStringOf = (table: Table): string =>
    [table.schema.primKey.src, ...table.schema.indexes.map((index) => index.src)].join(', ');

const historyRow = (score: number): HistoryRecord => ({
    timestamp: Date.now(),
    score,
    totalQuestions: 1,
    levelTitle: `Synthetic lesson ${score}`
});

async function openDirect(name: string): Promise<WordQuestDB> {
    const direct = new WordQuestDB(name);
    await direct.open();
    return direct;
}

async function countHistory(name: string): Promise<number> {
    const direct = await openDirect(name);
    const count = await direct.history.count();
    direct.close();
    return count;
}

async function readHistoryScores(name: string): Promise<number[]> {
    const direct = await openDirect(name);
    const rows = await direct.history.toArray();
    direct.close();
    return rows.map((row) => row.score);
}

const trackedListeners: Array<{ eventName: string; listener: jest.Mock }> = [];

function listen(eventName: string): jest.Mock {
    const listener = jest.fn();
    window.addEventListener(eventName, listener);
    trackedListeners.push({ eventName, listener });
    return listener;
}

/** Resolves once `predicate` holds (polled on real timers; IndexedDB settles within a few ticks). */
async function until(predicate: () => boolean): Promise<void> {
    for (let attempt = 0; attempt < 200; attempt += 1) {
        if (predicate()) return;
        await new Promise((resolve) => setTimeout(resolve, 5));
    }
    throw new Error('condition was not met in time');
}

const dispatchSpy = () => jest.spyOn(window, 'dispatchEvent');

describe('WordQuestDB schema is untouched by seats', () => {
    test('keeps CURRENT_DB_SCHEMA_VERSION at 16 and the v16 store declarations byte for byte', async () => {
        expect(CURRENT_DB_SCHEMA_VERSION).toBe(16);
        await db.open();
        expect(db.verno).toBe(CURRENT_DB_SCHEMA_VERSION);
        expect(db.tables.map((table) => table.name)).toEqual(Object.keys(EXPECTED_V16_STORES));
        for (const table of db.tables) {
            expect([table.name, storeStringOf(table)]).toEqual([table.name, EXPECTED_V16_STORES[table.name]]);
        }
    });

    test('every seat database (legacy name or seat name) is the same schema', async () => {
        for (const name of ['WordQuestDB', OWL_DB, 'WordQuestIsolationProbe']) {
            const probe = await openDirect(name);
            expect(probe.verno).toBe(16);
            expect(probe.tables.map(storeStringOf)).toEqual(Object.values(EXPECTED_V16_STORES));
            probe.close();
            if (name === 'WordQuestIsolationProbe') await Dexie.delete(name);
        }
    });

    test('the constructor still defaults to the legacy database name', () => {
        const legacy = new WordQuestDB();
        const named = new WordQuestDB('WordQuestIsolationProbe2');
        expect(legacy.name).toBe('WordQuestDB');
        expect(named.name).toBe('WordQuestIsolationProbe2');
        legacy.close();
        named.close();
    });

    test('every non-default seat maps to its own WordQuestDB__<seatId> database', () => {
        for (const seat of LOCAL_SEAT_PROFILES) {
            expect(new WordQuestDB(seat.dbName).name).toBe(seat.id === DEFAULT_SEAT_ID ? 'WordQuestDB' : `WordQuestDB__${seat.id}`);
        }
    });
});

describe('db: a transparent proxy for the active seat', () => {
    test('is still a WordQuestDB/Dexie and exposes every table and the legacy name by default', async () => {
        expect(db).toBeInstanceOf(WordQuestDB);
        expect(db).toBeInstanceOf(Dexie);
        expect(db.name).toBe('WordQuestDB');
        expect(getActiveSeatId()).toBe(DEFAULT_SEAT_ID);
        for (const tableName of Object.keys(EXPECTED_V16_STORES)) {
            expect(tableName in db).toBe(true);
            expect(Object.keys(db)).toContain(tableName);
            expect(db.table(tableName).name).toBe(tableName);
        }
        expect(db.tables).toHaveLength(15);
    });

    test('routes ordinary table calls to the real default database', async () => {
        await db.history.put(historyRow(1));
        expect(await countHistory('WordQuestDB')).toBe(1);
        expect(await readHistoryScores('WordQuestDB')).toEqual([1]);
        expect(await db.history.toArray()).toEqual([expect.objectContaining({ score: 1 })]);
        await db.history.clear();
        expect(await countHistory('WordQuestDB')).toBe(0);
    });

    test('routes transactions, detached prototype methods and property writes to the active instance', async () => {
        await db.history.put(historyRow(3));
        await db.transaction('rw', db.history, async () => {
            await db.history.put(historyRow(4));
        });
        expect(await readHistoryScores('WordQuestDB')).toEqual([3, 4]);

        // Bound methods keep working when detached from the proxy (`this` is the real instance).
        const detachedIsOpen = db.isOpen;
        const detachedHasBeenClosed = db.hasBeenClosed;
        expect(detachedIsOpen()).toBe(true);
        expect(detachedHasBeenClosed()).toBeFalsy();

        // The Dexie event hub is an own callable with subscription properties; binding would drop them.
        expect(typeof db.on).toBe('function');
        expect(typeof db.on.ready.subscribe).toBe('function');
        expect(typeof db.on.populate.fire).toBe('function');

        Reflect.set(db, '_seatIsolationProbe', 7);
        expect(Reflect.get(db, '_seatIsolationProbe')).toBe(7);
        expect('_seatIsolationProbe' in db).toBe(true);
        expect(Object.keys(db)).toContain('_seatIsolationProbe');
        expect(Reflect.deleteProperty(db, '_seatIsolationProbe')).toBe(true);
        expect('_seatIsolationProbe' in db).toBe(false);
    });

    test('backups made through the default-parameter `db` read the active seat', async () => {
        const { createIndexedDBBackup } = await import('./backup');
        await db.history.put(historyRow(5));
        const backup = await createIndexedDBBackup();
        expect(backup.schemaVersion).toBe(CURRENT_DB_SCHEMA_VERSION);
        expect(backup.tables.history).toEqual([expect.objectContaining({ score: 5 })]);
        await db.history.clear();
    });
});

describe('switchActiveSeat', () => {
    test('moves `db` from WordQuestDB to WordQuestDB__seat-owl and keeps the two databases isolated', async () => {
        await db.history.put(historyRow(1));
        const seatChanged = listen(SEAT_CHANGED_EVENT);
        const evidenceUpdated = listen(LEARNING_EVIDENCE_UPDATED_EVENT);

        const profile = await switchActiveSeat('seat-owl');

        expect(profile).toEqual(expect.objectContaining({ id: 'seat-owl', dbName: OWL_DB }));
        expect(db.name).toBe(OWL_DB);
        expect(getActiveSeatId()).toBe('seat-owl');
        expect(localStorage.getItem(ACTIVE_SEAT_STORAGE_KEY)).toBe('seat-owl');
        expect(seatChanged).toHaveBeenCalledTimes(1);
        expect((seatChanged.mock.calls[0][0] as CustomEvent).detail).toEqual({ seatId: 'seat-owl' });
        expect(evidenceUpdated).toHaveBeenCalledTimes(1);
        // The desk is told to refresh only after `db` already points at the new seat.
        const seatChangedOrder = seatChanged.mock.invocationCallOrder[0];
        const evidenceUpdatedOrder = evidenceUpdated.mock.invocationCallOrder[0];
        expect(seatChangedOrder).toBeLessThan(evidenceUpdatedOrder);

        // The same call sites now write to the owl's database; the default desk is untouched.
        await db.history.put(historyRow(2));
        expect(await readHistoryScores(OWL_DB)).toEqual([2]);
        expect(await readHistoryScores('WordQuestDB')).toEqual([1]);

        await switchActiveSeat('seat-default');
        expect(db.name).toBe('WordQuestDB');
        expect(await readHistoryScores('WordQuestDB')).toEqual([1]);
        expect(await readHistoryScores(OWL_DB)).toEqual([2]);
        expect(seatChanged).toHaveBeenCalledTimes(2);
    });

    test('is a clean no-op for the seat that is already active: nothing closes, nothing is announced', async () => {
        await db.history.put(historyRow(6));
        localStorage.removeItem(ACTIVE_SEAT_STORAGE_KEY);
        const dispatch = dispatchSpy();
        expect(db.isOpen()).toBe(true);

        const profile = await switchActiveSeat('seat-default');

        expect(profile.id).toBe('seat-default');
        expect(dispatch).not.toHaveBeenCalled();
        expect(db.name).toBe('WordQuestDB');
        expect(db.isOpen()).toBe(true);
        expect(await db.history.count()).toBe(1);
        expect(localStorage.getItem(ACTIVE_SEAT_STORAGE_KEY)).toBeNull();
        dispatch.mockRestore();
    });

    test('rejects an unknown seat id without touching the current seat or storage', async () => {
        localStorage.removeItem(ACTIVE_SEAT_STORAGE_KEY);
        const dispatch = dispatchSpy();
        await expect(switchActiveSeat('seat-eagle' as LocalSeatId)).rejects.toThrow(/Unknown local seat/);
        await expect(switchActiveSeat('Bella' as LocalSeatId)).rejects.toThrow(/Unknown local seat/);
        expect(db.name).toBe('WordQuestDB');
        expect(getActiveSeatId()).toBe('seat-default');
        expect(localStorage.getItem(ACTIVE_SEAT_STORAGE_KEY)).toBeNull();
        expect(dispatch).not.toHaveBeenCalled();
        dispatch.mockRestore();
    });

    test('a stale table reference from the previous seat fails closed instead of reopening its database', async () => {
        const staleHistory = db.history;
        await switchActiveSeat('seat-owl');
        let failure: unknown;
        try {
            await staleHistory.toArray();
        } catch (error) {
            failure = error;
        }
        expect(failure).toBeInstanceOf(Error);
        expect((failure as Error).name).toBe('DatabaseClosedError');
        // The previous seat's database was never reopened behind the switch.
        expect(await countHistory('WordQuestDB')).toBe(0);
        expect(await db.history.count()).toBe(0);
    });
});

describe('resetActiveSeatData', () => {
    const seedStorage = () => {
        localStorage.setItem('word-quest-settings', JSON.stringify({ apiKey: 'synthetic-key', language: 'zh', theme: 'dark' }));
        localStorage.setItem('word-quest-daily-challenge', '{"date":"2026-01-01"}');
        localStorage.setItem('word-quest-game-state', '{"savedAt":1}');
        localStorage.setItem('word-quest-learning-run', '{"format":"x"}');
        localStorage.setItem('word-quest-revenge', '[{"id":1}]');
        localStorage.setItem('word-quest-achievements', '["first_win"]');
        localStorage.setItem('word-quest-achievement-stats', '{"totalCorrect":9}');
        localStorage.setItem('word-quest-revenge::seat-owl', '[{"id":2}]');
        localStorage.setItem('word-quest-achievements::seat-owl', '[]');
        localStorage.setItem('word-quest-game-state::seat-fox', '{"savedAt":3}');
    };

    test('wipes ONLY the active seat (owl): its rows, its storage namespace, nothing else', async () => {
        await db.history.put(historyRow(1));
        await db.mistakes.put({ questionId: 1, questionText: 'q', wrongAnswer: 'a', correctAnswer: 'b', explanation: 'e', timestamp: 1 });
        await switchActiveSeat('seat-owl');
        await db.history.put(historyRow(2));
        await db.mistakes.put({ questionId: 2, questionText: 'r', wrongAnswer: 'a', correctAnswer: 'b', explanation: 'e', timestamp: 2 });
        seedStorage();
        localStorage.setItem(ACTIVE_SEAT_STORAGE_KEY, 'seat-owl');
        const seatChanged = listen(SEAT_CHANGED_EVENT);
        const evidenceUpdated = listen(LEARNING_EVIDENCE_UPDATED_EVENT);

        await resetActiveSeatData();

        // IndexedDB: owl empty, default desk untouched.
        expect(await readHistoryScores(OWL_DB)).toEqual([]);
        expect(await countHistory('WordQuestDB')).toBe(1);
        const defaultDirect = await openDirect('WordQuestDB');
        expect(await defaultDirect.mistakes.count()).toBe(1);
        defaultDirect.close();
        const owlDirect = await openDirect(OWL_DB);
        expect(await owlDirect.mistakes.count()).toBe(0);
        owlDirect.close();

        // The proxy is a fresh, working instance for the same seat.
        expect(db.name).toBe(OWL_DB);
        expect(getActiveSeatId()).toBe('seat-owl');
        expect(await db.history.count()).toBe(0);
        await db.history.put(historyRow(3));
        expect(await readHistoryScores(OWL_DB)).toEqual([3]);

        // localStorage: only the owl namespace.
        expect(localStorage.getItem('word-quest-revenge::seat-owl')).toBeNull();
        expect(localStorage.getItem('word-quest-achievements::seat-owl')).toBeNull();
        expect(localStorage.getItem('word-quest-settings')).toBe(JSON.stringify({ apiKey: 'synthetic-key', language: 'zh', theme: 'dark' }));
        expect(localStorage.getItem(ACTIVE_SEAT_STORAGE_KEY)).toBe('seat-owl');
        expect(localStorage.getItem('word-quest-daily-challenge')).toBe('{"date":"2026-01-01"}');
        expect(localStorage.getItem('word-quest-game-state')).toBe('{"savedAt":1}');
        expect(localStorage.getItem('word-quest-learning-run')).toBe('{"format":"x"}');
        expect(localStorage.getItem('word-quest-revenge')).toBe('[{"id":1}]');
        expect(localStorage.getItem('word-quest-achievements')).toBe('["first_win"]');
        expect(localStorage.getItem('word-quest-achievement-stats')).toBe('{"totalCorrect":9}');
        expect(localStorage.getItem('word-quest-game-state::seat-fox')).toBe('{"savedAt":3}');

        // Only the desk refresh is announced; the seat did not change.
        expect(evidenceUpdated).toHaveBeenCalledTimes(1);
        expect(seatChanged).not.toHaveBeenCalled();
        await db.history.clear();
    });

    test('on the default seat removes the legacy keys only and never a namespaced key', async () => {
        await db.history.put(historyRow(7));
        seedStorage();
        localStorage.removeItem(ACTIVE_SEAT_STORAGE_KEY);
        const evidenceUpdated = listen(LEARNING_EVIDENCE_UPDATED_EVENT);

        await resetActiveSeatData();

        expect(await countHistory('WordQuestDB')).toBe(0);
        for (const key of ['word-quest-daily-challenge', 'word-quest-game-state', 'word-quest-learning-run', 'word-quest-revenge', 'word-quest-achievements', 'word-quest-achievement-stats']) {
            expect(localStorage.getItem(key)).toBeNull();
        }
        expect(localStorage.getItem('word-quest-revenge::seat-owl')).toBe('[{"id":2}]');
        expect(localStorage.getItem('word-quest-achievements::seat-owl')).toBe('[]');
        expect(localStorage.getItem('word-quest-game-state::seat-fox')).toBe('{"savedAt":3}');
        expect(localStorage.getItem('word-quest-settings')).toBe(JSON.stringify({ apiKey: 'synthetic-key', language: 'zh', theme: 'dark' }));
        expect(localStorage.getItem(ACTIVE_SEAT_STORAGE_KEY)).toBeNull();
        expect(evidenceUpdated).toHaveBeenCalledTimes(1);
        expect(db.name).toBe('WordQuestDB');
    });

    test('announces the refresh only once a working instance for the same seat is back', async () => {
        let nameWhenAnnounced = '';
        let countWhenAnnounced = -1;
        const listener = jest.fn(() => {
            nameWhenAnnounced = db.name;
            void db.history.count().then((count) => { countWhenAnnounced = count; });
        });
        await db.history.put(historyRow(8));
        window.addEventListener(LEARNING_EVIDENCE_UPDATED_EVENT, listener);
        trackedListeners.push({ eventName: LEARNING_EVIDENCE_UPDATED_EVENT, listener });

        await resetActiveSeatData();
        await until(() => countWhenAnnounced !== -1);

        expect(listener).toHaveBeenCalledTimes(1);
        expect(nameWhenAnnounced).toBe('WordQuestDB');
        expect(countWhenAnnounced).toBe(0);
    });
});

// --- Red-Team P2-2 · a seat switch that lands in the middle of "Clear This Seat" ----------------------------------

describe('resetActiveSeatData while a seat switch lands mid-reset (Red-Team P2-2)', () => {
    test('keeps `db` wired to the newly selected seat instead of swinging back to the seat being cleared', async () => {
        // The default desk holds one row; the owl's desk does not exist yet.
        await db.history.put(historyRow(1));
        expect(await readHistoryScores('WordQuestDB')).toEqual([1]);

        // Witness the race precisely: `delete()` on the default desk is wrapped so the test can prove the
        // seat switch landed while that delete was still in flight (it settles on later IndexedDB ticks).
        const realDelete = Dexie.prototype.delete;
        let deleteInFlight = false;
        const deleteSpy = jest.spyOn(Dexie.prototype, 'delete').mockImplementation(function (this: Dexie) {
            deleteInFlight = true;
            return realDelete.call(this).then(
                () => { deleteInFlight = false; },
                (error: unknown) => { deleteInFlight = false; throw error; }
            );
        });

        const reset = resetActiveSeatData();
        expect(deleteInFlight).toBe(true);
        expect(getActiveSeatId()).toBe(DEFAULT_SEAT_ID);

        // The learner picks another seat while "Clear This Seat" is still deleting the default desk.
        const profile = await switchActiveSeat('seat-owl');
        expect(profile.id).toBe('seat-owl');
        expect(deleteInFlight).toBe(true);
        expect(db.name).toBe(OWL_DB);

        await reset;
        expect(deleteInFlight).toBe(false);
        deleteSpy.mockRestore();

        // The reset finished its own job: the default desk's database is gone, not reopened by anyone.
        expect(await Dexie.exists('WordQuestDB')).toBe(false);
        // The proxy still points at the seat the learner selected, never back at the cleared one.
        expect(getActiveSeatId()).toBe('seat-owl');
        expect(db.name).toBe(OWL_DB);
        expect(localStorage.getItem(ACTIVE_SEAT_STORAGE_KEY)).toBe('seat-owl');

        // Every call site that writes through `db` now lands in the owl's database and nothing else.
        await db.history.put(historyRow(2));
        expect(await db.history.toArray()).toEqual([expect.objectContaining({ score: 2 })]);
        expect(await readHistoryScores(OWL_DB)).toEqual([2]);
        expect(await Dexie.exists('WordQuestDB')).toBe(false);

        // Switching back later is still a clean, ordinary switch.
        await switchActiveSeat('seat-default');
        expect(db.name).toBe('WordQuestDB');
        expect(await db.history.count()).toBe(0);
        expect(await readHistoryScores(OWL_DB)).toEqual([2]);
    });
});

describe('learner-scoped localStorage readers through the real modules', () => {
    test('keep legacy keys on the default seat and read/write their own namespace on another seat', async () => {
        const entry = { id: 1, type: 'vocab' as const, question: 'Synthetic?', options: ['a', 'b'], correct_index: 0, explanation: 'e', sourceContextSpan: 'revenge' };

        persistRevengeQueue([entry]);
        saveGameStateSnapshot({ questions: [{ id: 1 }], currentIndex: 0, score: 4 });
        expect(localStorage.getItem('word-quest-revenge')).toBe(JSON.stringify([entry]));
        expect(localStorage.getItem('word-quest-game-state')).not.toBeNull();
        expect(loadInitialRevengeQueue()).toEqual([entry]);
        expect(loadSavedGameStateSnapshot()?.score).toBe(4);

        await switchActiveSeat('seat-owl');

        // Nothing from the default desk is visible here.
        expect(loadInitialRevengeQueue()).toEqual([]);
        expect(loadSavedGameStateSnapshot()).toBeNull();
        persistRevengeQueue([{ ...entry, id: 2 }]);
        saveGameStateSnapshot({ questions: [{ id: 2 }], currentIndex: 0, score: 9 });
        expect(localStorage.getItem('word-quest-revenge::seat-owl')).toBe(JSON.stringify([{ ...entry, id: 2 }]));
        expect(localStorage.getItem('word-quest-game-state::seat-owl')).not.toBeNull();
        expect(loadInitialRevengeQueue()).toEqual([{ ...entry, id: 2 }]);
        expect(loadSavedGameStateSnapshot()?.score).toBe(9);

        // The default desk keeps its own data untouched.
        expect(localStorage.getItem('word-quest-revenge')).toBe(JSON.stringify([entry]));
        expect(localStorage.getItem(scopedSeatStorageKey('word-quest-game-state', DEFAULT_SEAT_ID))).not.toBeNull();

        // "Clear This Seat" removes exactly what these readers wrote for the owl.
        expect(clearLearnerStorageForSeat('seat-owl').sort()).toEqual(['word-quest-game-state::seat-owl', 'word-quest-revenge::seat-owl']);
        expect(loadInitialRevengeQueue()).toEqual([]);
        expect(loadSavedGameStateSnapshot()).toBeNull();
        expect(localStorage.getItem('word-quest-revenge')).toBe(JSON.stringify([entry]));
    });
});

// --- housekeeping ------------------------------------------------------------------------------------------

beforeEach(async () => {
    localStorage.clear();
    // Retire whichever instance holds each database, then delete the databases themselves.
    await switchActiveSeat('seat-owl');
    await Dexie.delete('WordQuestDB').catch(() => undefined);
    await switchActiveSeat('seat-default');
    await Dexie.delete(OWL_DB).catch(() => undefined);
    setActiveSeatId(DEFAULT_SEAT_ID);
});

afterEach(async () => {
    for (const { eventName, listener } of trackedListeners.splice(0)) {
        window.removeEventListener(eventName, listener);
    }
    jest.restoreAllMocks();
    await switchActiveSeat('seat-default');
});
