import { GREMLIN_PRACTICE_ITEM_LIMIT, selectGremlinPracticeItems } from './gremlinPractice';
import { GREMLINS } from './gremlins';
import { GOLDEN_UNIT_PACK } from './goldenUnitPack';
import { CONTROLLED_CONTENT_PACK_ID, getControlledPracticePool } from './controlledContentPack';
import { goldenUnitPackMonsters } from './goldenUnitPack';
import { isUnitPackSession } from './unitPack';
import type { Monster } from '@/store/gameStore';

const goldenPracticeIds = new Set(
    GOLDEN_UNIT_PACK.items.filter((item) => item.assessmentRole === 'practice').map((item) => item.id)
);
/** Pack provenance rides on pack monsters at runtime but is not part of the base `Monster` type. */
const packItemId = (monster: Monster): string | undefined => (monster as { packItemId?: string }).packItemId;
const contentPackId = (monster: Monster): string | undefined => (monster as { contentPackId?: string }).contentPackId;

describe('selectGremlinPracticeItems (Anti-Gremlin counter-attack)', () => {
    test('every Gremlin gets a non-empty, strictly-practice session of at most three targeted items', () => {
        expect(GREMLINS.length).toBeGreaterThan(0);
        for (const gremlin of GREMLINS) {
            const selection = selectGremlinPracticeItems(gremlin.objectiveIds);

            expect(selection.monsters.length).toBeGreaterThan(0);
            expect(selection.monsters.length).toBeLessThanOrEqual(GREMLIN_PRACTICE_ITEM_LIMIT);
            expect(selection.monsters.length).toBe(selection.goldenPackCount + selection.fallbackCount);
            for (const monster of selection.monsters) {
                expect(monster.assessmentRole).toBe('practice');
                expect(gremlin.objectiveIds).toContain(monster.learningObjectiveId);
                // Measurement items never surface in a free session.
                expect(monster.attemptKind).not.toBe('transfer');
                expect(monster.probeStage).toBeUndefined();
            }
            // Stems never repeat inside one counter-attack.
            const stems = selection.monsters.map((monster) => monster.question.trim().toLowerCase());
            expect(new Set(stems).size).toBe(stems.length);
            // The reviewed controlled top-up never re-exposes a context that is already in the session.
            const contexts = selection.monsters.map((monster) => monster.contextId);
            expect(new Set(contexts).size).toBe(contexts.length);
        }
    });

    test('draws a full three-item session from the Golden Pack for the Clock-Thief', () => {
        const selection = selectGremlinPracticeItems(['past_tense_basic']);

        expect(selection.goldenPackCount).toBe(3);
        expect(selection.fallbackCount).toBe(0);
        expect(selection.monsters.map(packItemId)).toEqual(['past-visited-spot-fix', 'past-played-spot-fix', 'past-went-spot-fix']);
        expect(selection.monsters.every((monster) => goldenPracticeIds.has(packItemId(monster)!))).toBe(true);
        expect(selection.monsters.every((monster) => contentPackId(monster) === GOLDEN_UNIT_PACK.packId)).toBe(true);
        // Irregular past-tense items (go -> went) are part of the Clock-Thief counter-attack, never left for later.
        expect(selection.monsters.map(packItemId)).toContain('past-went-spot-fix');
    });

    test('tops a short Golden Pack match up from the reviewed controlled pool without repeating a stem', () => {
        const selection = selectGremlinPracticeItems(['pronoun_reference']);

        // Only two reviewed practice items exist for this objective (one per source): the session
        // takes both rather than re-exposing a context or borrowing a measurement item.
        expect(selection.monsters).toHaveLength(2);
        expect(selection.goldenPackCount).toBe(1);
        expect(selection.fallbackCount).toBe(1);
        expect(packItemId(selection.monsters[0])).toBe('pronoun-she-evidence');
        const fallback = selection.monsters.slice(1);
        expect(fallback.every((monster) => packItemId(monster) === undefined && contentPackId(monster) === CONTROLLED_CONTENT_PACK_ID)).toBe(true);
        expect(fallback.every((monster) => monster.learningObjectiveId === 'pronoun_reference' && monster.assessmentRole === 'practice')).toBe(true);
        // Same target family as the Golden Pack item, but a strictly different context (supported practice, never new evidence).
        expect(fallback[0].itemFamilyId).toBe(selection.monsters[0].itemFamilyId);
        expect(fallback[0].contextId).not.toBe(selection.monsters[0].contextId);
        expect(fallback[0].question).not.toBe(selection.monsters[0].question);
    });

    test('tops the Echo-Skip up to three items with one controlled practice item', () => {
        const selection = selectGremlinPracticeItems(['present_simple']);

        expect(selection.monsters).toHaveLength(3);
        expect(selection.goldenPackCount).toBe(2);
        expect(selection.fallbackCount).toBe(1);
        expect(selection.monsters.slice(0, 2).map(packItemId)).toEqual(['present-walks-spot-fix', 'present-reads-spot-fix']);
        expect(selection.monsters[2].learningObjectiveId).toBe('present_simple');
        expect(contentPackId(selection.monsters[2])).toBe(CONTROLLED_CONTENT_PACK_ID);
    });

    test('a Gremlin with several objectives (Fog-Clue) spreads its items across those objectives', () => {
        const selection = selectGremlinPracticeItems(['reading_detail', 'reading_inference']);

        const objectives = new Set(selection.monsters.map((monster) => monster.learningObjectiveId));
        expect(objectives).toEqual(new Set(['reading_detail', 'reading_inference']));
        expect(selection.goldenPackCount).toBe(2);
    });

    test('is deterministic and depends only on its inputs', () => {
        const first = selectGremlinPracticeItems(['preposition_place_time']);
        const second = selectGremlinPracticeItems(['preposition_place_time']);

        expect(second).toEqual(first);
        expect(selectGremlinPracticeItems(['present_simple'])).not.toEqual(first);
    });

    test('respects a smaller limit and returns nothing for an empty objective list', () => {
        expect(selectGremlinPracticeItems(['past_tense_basic'], { limit: 1 }).monsters).toHaveLength(1);
        expect(selectGremlinPracticeItems(['past_tense_basic'], { limit: 0 })).toEqual({ monsters: [], goldenPackCount: 0, fallbackCount: 0 });
        expect(selectGremlinPracticeItems([])).toEqual({ monsters: [], goldenPackCount: 0, fallbackCount: 0 });
    });

    test('honours an injected pack and fallback pool (no hidden global source)', () => {
        const fallbackPool = getControlledPracticePool();
        const selection = selectGremlinPracticeItems(['vocab_context_meaning'], { pack: GOLDEN_UNIT_PACK, fallbackPool });

        expect(selection.monsters).toHaveLength(2);
        expect(selection.goldenPackCount).toBe(1);
        expect(selection.fallbackCount).toBe(1);
        expect(selection.monsters[1]).toBe(fallbackPool.find((item) => item.learningObjectiveId === 'vocab_context_meaning'));
    });

    test('a Golden Pack counter-attack is classified as a unit pack session; a controlled-only one is not', () => {
        const fromGolden = selectGremlinPracticeItems(['present_simple']);
        expect(isUnitPackSession(fromGolden.monsters, false)).toBe(true);

        const controlledOnly = selectGremlinPracticeItems(['vocab_context_meaning'], { fallbackPool: getControlledPracticePool() })
            .monsters.filter((monster) => packItemId(monster) === undefined);
        expect(isUnitPackSession(controlledOnly, false)).toBe(false);
        expect(isUnitPackSession(goldenUnitPackMonsters().slice(0, 3), true)).toBe(false);
    });
});
