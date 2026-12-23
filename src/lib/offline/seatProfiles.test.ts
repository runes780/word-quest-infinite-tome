import {
    ACTIVE_SEAT_STORAGE_KEY,
    DEFAULT_SEAT_DATABASE_NAME,
    DEFAULT_SEAT_ID,
    LEARNER_SCOPED_STORAGE_KEYS,
    LOCAL_SEAT_IDS,
    LOCAL_SEAT_PROFILES,
    clearLearnerStorageForSeat,
    getActiveSeatId,
    getSeatDatabaseName,
    getSeatProfile,
    isValidSeatId,
    readStoredSeatId,
    scopedSeatStorageKey,
    setActiveSeatId,
    writeStoredSeatId,
    type LocalSeatId
} from './seatProfiles';

/**
 * Anonymous Local Seats · Classroom Ecosystem V4 / R04.
 *
 * The registry is the privacy boundary of the whole feature: it must be impossible to store a real
 * student name in a seat, the default seat must keep every legacy key and database name so existing
 * installations and E2E tests see no change, and every helper must fall back safely on garbage.
 */

const SPEC_SEATS: ReadonlyArray<{ id: LocalSeatId; badge: string; glyph: string; en: string; zh: string }> = [
    { id: 'seat-default', badge: 'A', glyph: '📖', en: 'Default Desk', zh: '默认书桌' },
    { id: 'seat-owl', badge: 'B', glyph: '🦉', en: 'Owl Seat', zh: '猫头鹰席位' },
    { id: 'seat-fox', badge: 'C', glyph: '🦊', en: 'Fox Seat', zh: '狐狸席位' },
    { id: 'seat-otter', badge: 'D', glyph: '🦦', en: 'Otter Seat', zh: '水獭席位' },
    { id: 'seat-robin', badge: 'E', glyph: '🐦', en: 'Robin Seat', zh: '知更鸟席位' },
    { id: 'seat-turtle', badge: 'F', glyph: '🐢', en: 'Turtle Seat', zh: '海龟席位' }
];

/** Key words that would turn a seat into a learner record. None may ever appear on a profile. */
const PII_KEY_PATTERN = /name|student|pupil|child|learner|email|phone|school|class|room|teacher|parent|guardian|note|comment|avatar|photo|color|colour|birthday|age|idcard|address/i;

/** `dbName` is the IndexedDB database identifier of a seat (`WordQuestDB__seat-owl`), never a person's name. */
const DATABASE_NAME_KEY = 'dbName';

const DEFAULT_PROFILE = getSeatProfile(DEFAULT_SEAT_ID);

beforeEach(() => {
    localStorage.clear();
    setActiveSeatId(DEFAULT_SEAT_ID);
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe('LOCAL_SEAT_PROFILES catalog invariants', () => {
    test('offers exactly the six curated seats, in spec order, each present once', () => {
        expect(LOCAL_SEAT_PROFILES).toHaveLength(6);
        expect(LOCAL_SEAT_IDS).toEqual(SPEC_SEATS.map((seat) => seat.id));
        expect(LOCAL_SEAT_PROFILES.map((seat) => seat.id)).toEqual(SPEC_SEATS.map((seat) => seat.id));
        expect(new Set(LOCAL_SEAT_PROFILES.map((seat) => seat.id)).size).toBe(6);
    });

    test('matches the spec badge, glyph and bilingual labels seat by seat', () => {
        LOCAL_SEAT_PROFILES.forEach((seat, index) => {
            const spec = SPEC_SEATS[index];
            expect(seat).toEqual(expect.objectContaining({
                id: spec.id,
                badge: spec.badge,
                glyph: spec.glyph,
                label: { en: spec.en, zh: spec.zh }
            }));
        });
    });

    test('seat-default is always first and is the default seat', () => {
        expect(DEFAULT_SEAT_ID).toBe('seat-default');
        expect(LOCAL_SEAT_PROFILES[0].id).toBe(DEFAULT_SEAT_ID);
        expect(DEFAULT_PROFILE.id).toBe(DEFAULT_SEAT_ID);
    });

    test('badges are six unique single capital letters A–F and glyphs are unique', () => {
        const badges = LOCAL_SEAT_PROFILES.map((seat) => seat.badge);
        expect(badges).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
        for (const badge of badges) expect(badge).toMatch(/^[A-Z]$/);
        const glyphs = LOCAL_SEAT_PROFILES.map((seat) => seat.glyph);
        expect(new Set(glyphs).size).toBe(6);
        for (const glyph of glyphs) expect(glyph.length).toBeGreaterThan(0);
    });

    test('is frozen, like every profile and label, so a seat can never be edited at runtime', () => {
        expect(Object.isFrozen(LOCAL_SEAT_PROFILES)).toBe(true);
        for (const seat of LOCAL_SEAT_PROFILES) {
            expect(Object.isFrozen(seat)).toBe(true);
            expect(Object.isFrozen(seat.label)).toBe(true);
        }
    });
});

describe('privacy by construction: a seat has no field that could hold a real name', () => {
    test('every profile exposes exactly id, badge, glyph, label and dbName', () => {
        for (const seat of LOCAL_SEAT_PROFILES) {
            expect(Object.keys(seat).sort()).toEqual(['badge', 'dbName', 'glyph', 'id', 'label']);
            expect(Object.keys(seat.label).sort()).toEqual(['en', 'zh']);
        }
    });

    test('no key on any seat (at any depth) looks like identity data', () => {
        const walk = (value: unknown, path: string): string[] => {
            if (value === null || typeof value !== 'object') return [];
            return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => {
                const here = `${path}.${key}`;
                // `dbName` names a database, not a person; it is covered by the exact-shape test above.
                return key === DATABASE_NAME_KEY ? [] : [here, ...walk(child, here)];
            });
        };
        for (const seat of LOCAL_SEAT_PROFILES) {
            for (const keyPath of walk(seat, 'seat')) {
                expect(`${seat.id}${keyPath}`).not.toMatch(PII_KEY_PATTERN);
            }
        }
    });

    test('every label is a short curated animal/desk name, never free text typed by a user', () => {
        for (const seat of LOCAL_SEAT_PROFILES) {
            expect(seat.label.en.split(' ')).toHaveLength(2);
            expect(seat.label.en.endsWith(' Desk') || seat.label.en.endsWith(' Seat')).toBe(true);
            expect(seat.label.zh.length).toBeLessThanOrEqual(6);
            expect(seat.label.zh.endsWith('书桌') || seat.label.zh.endsWith('席位')).toBe(true);
        }
    });
});

describe('database and storage naming', () => {
    test("'seat-default' keeps the legacy 'WordQuestDB' name (100% backward compatible)", () => {
        expect(DEFAULT_SEAT_DATABASE_NAME).toBe('WordQuestDB');
        expect(getSeatDatabaseName(DEFAULT_SEAT_ID)).toBe('WordQuestDB');
        expect(getSeatDatabaseName(undefined)).toBe('WordQuestDB');
        expect(getSeatDatabaseName(null)).toBe('WordQuestDB');
        expect(DEFAULT_PROFILE.dbName).toBe('WordQuestDB');
    });

    test("every other seat owns 'WordQuestDB__<seatId>'", () => {
        for (const seat of LOCAL_SEAT_PROFILES) {
            if (seat.id === DEFAULT_SEAT_ID) continue;
            expect(getSeatDatabaseName(seat.id)).toBe(`WordQuestDB__${seat.id}`);
            expect(seat.dbName).toBe(`WordQuestDB__${seat.id}`);
            expect(getSeatDatabaseName(seat.id)).toMatch(/^WordQuestDB__seat-[a-z]+$/);
        }
        expect(getSeatDatabaseName('seat-owl')).toBe('WordQuestDB__seat-owl');
    });

    test('unknown ids never invent a database: they fall back to the default database', () => {
        expect(getSeatDatabaseName('seat-eagle')).toBe('WordQuestDB');
        expect(getSeatDatabaseName('WordQuestDB__seat-owl')).toBe('WordQuestDB');
        expect(getSeatDatabaseName(42 as unknown as string)).toBe('WordQuestDB');
    });

    test('the six database names are all distinct, so no two seats can share a database', () => {
        const names = new Set(LOCAL_SEAT_PROFILES.map((seat) => seat.dbName));
        expect(names.size).toBe(6);
    });
});

describe('scopedSeatStorageKey', () => {
    test('returns the base key verbatim for the default seat (legacy key names are preserved)', () => {
        expect(scopedSeatStorageKey('word-quest-revenge', DEFAULT_SEAT_ID)).toBe('word-quest-revenge');
        expect(scopedSeatStorageKey('word-quest-revenge', undefined)).toBe('word-quest-revenge');
        expect(scopedSeatStorageKey('word-quest-revenge', null)).toBe('word-quest-revenge');
        expect(scopedSeatStorageKey('word-quest-game-state', 'seat-default')).toBe('word-quest-game-state');
    });

    test("namespaces every other seat as '<baseKey>::<seatId>'", () => {
        expect(scopedSeatStorageKey('word-quest-revenge', 'seat-owl')).toBe('word-quest-revenge::seat-owl');
        expect(scopedSeatStorageKey('word-quest-revenge', 'seat-turtle')).toBe('word-quest-revenge::seat-turtle');
        for (const seat of LOCAL_SEAT_PROFILES) {
            if (seat.id === DEFAULT_SEAT_ID) continue;
            expect(scopedSeatStorageKey('k', seat.id)).toBe(`k::${seat.id}`);
        }
    });

    test('gives all six seats distinct keys for one base key, so no seat reads another seat\u2019s data', () => {
        const keys = new Set(LOCAL_SEAT_PROFILES.map((seat) => scopedSeatStorageKey('word-quest-achievement-stats', seat.id)));
        expect(keys.size).toBe(6);
    });

    test('treats an unknown or malformed seat id as the default seat instead of creating a new namespace', () => {
        expect(scopedSeatStorageKey('k', 'seat-eagle')).toBe('k');
        expect(scopedSeatStorageKey('k', 'SEAT-OWL')).toBe('k');
        expect(scopedSeatStorageKey('k', ' seat-owl')).toBe('k');
        expect(scopedSeatStorageKey('k', 'owl')).toBe('k');
        expect(scopedSeatStorageKey('k', 7 as unknown as string)).toBe('k');
    });

    test('every learner-scoped base key stays inside its own namespace for a non-default seat', () => {
        for (const baseKey of LEARNER_SCOPED_STORAGE_KEYS) {
            expect(baseKey).toMatch(/^word-quest-[a-z-]+$/);
            expect(scopedSeatStorageKey(baseKey, 'seat-fox')).toBe(`${baseKey}::seat-fox`);
            expect(scopedSeatStorageKey(baseKey, 'seat-fox').startsWith(baseKey)).toBe(true);
        }
    });
});

describe('LEARNER_SCOPED_STORAGE_KEYS allowlist', () => {
    test('covers exactly the seven learner-scoped stores (warm-up, session snapshot, run snapshot, revenge queue, achievements, stats, co-authored tome pages)', () => {
        expect([...LEARNER_SCOPED_STORAGE_KEYS].sort()).toEqual([
            'word-quest-achievement-stats',
            'word-quest-achievements',
            'word-quest-daily-challenge',
            'word-quest-game-state',
            'word-quest-learning-run',
            'word-quest-revenge',
            'word-quest-tome-my-pages'
        ]);
        expect(Object.isFrozen(LEARNER_SCOPED_STORAGE_KEYS)).toBe(true);
    });

    test('never lists app settings or the active-seat marker, which a seat reset must leave alone', () => {
        expect(LEARNER_SCOPED_STORAGE_KEYS).not.toContain('word-quest-settings');
        expect(LEARNER_SCOPED_STORAGE_KEYS).not.toContain(ACTIVE_SEAT_STORAGE_KEY);
        expect(LEARNER_SCOPED_STORAGE_KEYS).not.toContain('word-quest-active-seat');
    });
});

describe('isValidSeatId and getSeatProfile', () => {
    test('accepts exactly the six catalog ids', () => {
        for (const seat of LOCAL_SEAT_PROFILES) expect(isValidSeatId(seat.id)).toBe(true);
    });

    test('rejects everything else without throwing', () => {
        const invalid: unknown[] = ['', 'seat-eagle', 'SEAT-OWL', 'seat-owl ', 'owl', 'WordQuestDB__seat-owl', 'seat-default\0', null, undefined, 0, 42, true, {}, ['seat-owl'], Symbol('x'), () => 'seat-owl'];
        for (const value of invalid) expect(isValidSeatId(value)).toBe(false);
    });

    test('resolves each catalog id to its own profile', () => {
        for (const seat of LOCAL_SEAT_PROFILES) expect(getSeatProfile(seat.id)).toBe(seat);
    });

    test('always falls back safely to the default desk for unknown, empty or null ids', () => {
        expect(getSeatProfile('seat-eagle')).toBe(DEFAULT_PROFILE);
        expect(getSeatProfile('')).toBe(DEFAULT_PROFILE);
        expect(getSeatProfile(null)).toBe(DEFAULT_PROFILE);
        expect(getSeatProfile(undefined)).toBe(DEFAULT_PROFILE);
        expect(getSeatProfile(42 as unknown as string)).toBe(DEFAULT_PROFILE);
        expect(getSeatProfile().id).toBe('seat-default');
    });
});

describe('readStoredSeatId / writeStoredSeatId', () => {
    test('reads the default desk when nothing is stored', () => {
        expect(localStorage.getItem(ACTIVE_SEAT_STORAGE_KEY)).toBeNull();
        expect(readStoredSeatId()).toBe('seat-default');
    });

    test('round-trips every seat id', () => {
        for (const seat of LOCAL_SEAT_PROFILES) {
            writeStoredSeatId(seat.id);
            expect(localStorage.getItem(ACTIVE_SEAT_STORAGE_KEY)).toBe(seat.id);
            expect(readStoredSeatId()).toBe(seat.id);
        }
    });

    test('stores the id, never a label or any other text', () => {
        writeStoredSeatId('seat-owl');
        expect(localStorage.getItem(ACTIVE_SEAT_STORAGE_KEY)).toBe('seat-owl');
        expect(localStorage.getItem(ACTIVE_SEAT_STORAGE_KEY)).not.toMatch(/Owl|猫头鹰/);
    });

    test('falls back to the default desk on a corrupted stored value and leaves it untouched', () => {
        localStorage.setItem(ACTIVE_SEAT_STORAGE_KEY, 'Bella Johnson');
        expect(readStoredSeatId()).toBe('seat-default');
        localStorage.setItem(ACTIVE_SEAT_STORAGE_KEY, 'seat-eagle');
        expect(readStoredSeatId()).toBe('seat-default');
        localStorage.setItem(ACTIVE_SEAT_STORAGE_KEY, '{"id":"seat-owl"}');
        expect(readStoredSeatId()).toBe('seat-default');
    });

    test('never persists an invalid seat id', () => {
        writeStoredSeatId('seat-eagle' as LocalSeatId);
        expect(localStorage.getItem(ACTIVE_SEAT_STORAGE_KEY)).toBeNull();
    });

    test('survives private mode: a throwing getItem reads as the default seat, a throwing setItem never throws', () => {
        const getItem = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('SecurityError'); });
        expect(readStoredSeatId()).toBe('seat-default');
        getItem.mockRestore();

        const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });
        expect(() => writeStoredSeatId('seat-owl')).not.toThrow();
        setItem.mockRestore();
        expect(error).toHaveBeenCalledTimes(1);
    });
});

describe('active seat mirror', () => {
    test('starts from the default seat and changes only through setActiveSeatId', () => {
        expect(getActiveSeatId()).toBe('seat-default');
        setActiveSeatId('seat-fox');
        expect(getActiveSeatId()).toBe('seat-fox');
        // The mirror is in-memory: it changes even if storage could not be written.
        expect(localStorage.getItem(ACTIVE_SEAT_STORAGE_KEY)).toBeNull();
    });

    test('a fresh module re-hydrates from storage, so a desk reload lands on the persisted seat', () => {
        writeStoredSeatId('seat-turtle');
        let fresh: { getActiveSeatId: () => LocalSeatId; readStoredSeatId: () => LocalSeatId } | null = null;
        jest.isolateModules(() => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            fresh = require('./seatProfiles') as typeof fresh;
        });
        expect(fresh?.readStoredSeatId()).toBe('seat-turtle');
        expect(fresh?.getActiveSeatId()).toBe('seat-turtle');
    });

    test('ignores invalid ids instead of corrupting the mirror', () => {
        setActiveSeatId('seat-owl');
        setActiveSeatId('seat-eagle' as LocalSeatId);
        setActiveSeatId(undefined as unknown as LocalSeatId);
        expect(getActiveSeatId()).toBe('seat-owl');
    });
});

describe('clearLearnerStorageForSeat', () => {
    const seed = (seatId: string) => {
        for (const baseKey of LEARNER_SCOPED_STORAGE_KEYS) {
            localStorage.setItem(scopedSeatStorageKey(baseKey, seatId), JSON.stringify({ baseKey, seatId }));
        }
    };

    test('removes exactly the active seat\u2019s learner keys and reports them', () => {
        seed(DEFAULT_SEAT_ID);
        const removed = clearLearnerStorageForSeat(DEFAULT_SEAT_ID);
        expect(removed.sort()).toEqual([...LEARNER_SCOPED_STORAGE_KEYS].sort());
        for (const baseKey of LEARNER_SCOPED_STORAGE_KEYS) expect(localStorage.getItem(baseKey)).toBeNull();
    });

    test('removes only one seat\u2019s namespace and leaves every other seat, settings and the active-seat marker untouched', () => {
        seed(DEFAULT_SEAT_ID);
        for (const seat of LOCAL_SEAT_PROFILES) seed(seat.id);
        localStorage.setItem('word-quest-settings', JSON.stringify({ apiKey: 'synthetic-key', language: 'zh', theme: 'dark' }));
        localStorage.setItem(ACTIVE_SEAT_STORAGE_KEY, 'seat-owl');

        const removed = clearLearnerStorageForSeat('seat-owl');

        expect(removed.every((key) => key.endsWith('::seat-owl'))).toBe(true);
        expect(removed).toHaveLength(LEARNER_SCOPED_STORAGE_KEYS.length);
        for (const baseKey of LEARNER_SCOPED_STORAGE_KEYS) {
            expect(localStorage.getItem(`${baseKey}::seat-owl`)).toBeNull();
            // The default seat keeps its legacy (unscoped) keys, every other seat keeps its namespace.
            expect(localStorage.getItem(baseKey)).not.toBeNull();
            expect(localStorage.getItem(`${baseKey}::seat-fox`)).not.toBeNull();
            expect(localStorage.getItem(`${baseKey}::seat-default`)).toBeNull();
        }
        expect(localStorage.getItem('word-quest-settings')).toBe(JSON.stringify({ apiKey: 'synthetic-key', language: 'zh', theme: 'dark' }));
        expect(localStorage.getItem(ACTIVE_SEAT_STORAGE_KEY)).toBe('seat-owl');
    });

    test('the default seat\u2019s reset never touches a namespaced key', () => {
        seed(DEFAULT_SEAT_ID);
        seed('seat-robin');
        clearLearnerStorageForSeat(DEFAULT_SEAT_ID);
        for (const baseKey of LEARNER_SCOPED_STORAGE_KEYS) {
            expect(localStorage.getItem(baseKey)).toBeNull();
            expect(localStorage.getItem(`${baseKey}::seat-robin`)).not.toBeNull();
        }
    });

    test('is a quiet no-op for an unknown id (treated as the default seat) and when nothing is stored', () => {
        expect(clearLearnerStorageForSeat('seat-eagle')).toEqual([]);
        seed('seat-owl');
        expect(clearLearnerStorageForSeat('seat-fox')).toEqual([]);
        expect(localStorage.getItem('word-quest-revenge::seat-owl')).not.toBeNull();
    });

    test('never throws when storage access fails; it reports what it could remove', () => {
        localStorage.setItem('word-quest-revenge', '[]');
        localStorage.setItem('word-quest-achievements', '[]');
        const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        const originalRemoveItem = Storage.prototype.removeItem;
        const removeItem = jest.spyOn(Storage.prototype, 'removeItem').mockImplementation(function (this: Storage, key: string) {
            if (key === 'word-quest-achievements') throw new Error('SecurityError');
            originalRemoveItem.call(this, key);
        });
        let removed: string[] = [];
        expect(() => { removed = clearLearnerStorageForSeat(DEFAULT_SEAT_ID); }).not.toThrow();
        removeItem.mockRestore();
        expect(removed).toEqual(['word-quest-revenge']);
        expect(localStorage.getItem('word-quest-revenge')).toBeNull();
        expect(localStorage.getItem('word-quest-achievements')).toBe('[]');
        expect(error).toHaveBeenCalledTimes(1);
    });
});
