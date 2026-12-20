import {
    MEASUREMENT_SLOT_TOTAL,
    buildStudioPackView,
    countFilledSlots,
    countPackContribution,
    summarizeSelectedStudioItems,
    summarizeStarterLibraryWithDraft
} from './studioCoverage';
import { summarizeOfflineMeasurementCoverage } from './retentionProbeResolver';
import { GOLDEN_UNIT_PACK, GOLDEN_UNIT_PACK_ID } from './goldenUnitPack';
import {
    CLOUDBRIDGE_WEATHER_PACK_ID,
    FORGOTTEN_LETTERS_PACK_ID,
    LANTERN_MARKET_PACK_ID,
    MOONLIT_OBSERVATORY_PACK,
    MOONLIT_OBSERVATORY_PACK_ID,
    STARTER_UNIT_PACKS,
    WHISPERING_HARBOR_PACK,
    WHISPERING_HARBOR_PACK_ID
} from './starterUnitPacks';
import { UNIT_PACK_FORMAT, UNIT_PACK_VERSION, type UnitPackItem } from './unitPack';

/**
 * Pack Studio coverage helpers · Pedagogy V3 / Q07.
 *
 * The studio never counts measurement slots itself: every helper builds a reviewed-pack view and
 * delegates to `summarizeOfflineMeasurementCoverage`. These tests pin that delegation (the studio
 * agrees with the library audit number for number) and the studio-specific behaviours: disabled
 * toggles remove items, edits are honoured item for item, and the library view replaces the chapter
 * being edited in place while a custom pack is layered beside the six built-in chapters.
 */

const GOLDEN_META = { packId: GOLDEN_UNIT_PACK_ID, title: GOLDEN_UNIT_PACK.title };

/** Every Golden Pack item of one objective. */
const goldenItemsOf = (objectiveId: UnitPackItem['learningObjectiveId']): UnitPackItem[] =>
    GOLDEN_UNIT_PACK.items.filter((item) => item.learningObjectiveId === objectiveId);

describe('MEASUREMENT_SLOT_TOTAL', () => {
    test('is the canonical 7 objectives × 4 slots', () => {
        expect(MEASUREMENT_SLOT_TOTAL).toBe(28);
    });
});

describe('buildStudioPackView', () => {
    test('wraps a selection in a pack view that keeps every item exactly as authored or edited', () => {
        const items = GOLDEN_UNIT_PACK.items.slice(0, 3);
        const view = buildStudioPackView(items, GOLDEN_META);
        expect(view).toEqual(expect.objectContaining({
            format: UNIT_PACK_FORMAT,
            version: UNIT_PACK_VERSION,
            packId: GOLDEN_UNIT_PACK_ID,
            title: GOLDEN_UNIT_PACK.title,
            reviewerStatus: 'educator-edited'
        }));
        expect(view.items).toHaveLength(3);
        // Same item objects, not clones or re-stamped copies: roles, probe stages, and statuses survive.
        view.items.forEach((item, index) => expect(item).toBe(items[index]));
    });
});

describe('summarizeSelectedStudioItems', () => {
    test('agrees with the library audit for an untouched chapter: Chapter 1 fills 13 of the 28 slots', () => {
        const coverage = summarizeSelectedStudioItems(GOLDEN_UNIT_PACK.items, GOLDEN_META);
        expect(coverage).toEqual(summarizeOfflineMeasurementCoverage([GOLDEN_UNIT_PACK]));
        expect(coverage).toEqual(expect.objectContaining({ packCount: 1, itemCount: GOLDEN_UNIT_PACK.items.length, complete: false }));
        expect(coverage.packs).toEqual([expect.objectContaining({ packId: GOLDEN_UNIT_PACK_ID, title: GOLDEN_UNIT_PACK.title })]);
        expect(countFilledSlots(coverage)).toEqual({ filled: 13, total: 28 });
        expect(coverage.missingSlots).toHaveLength(15);
    });

    test('honours disabled toggles: removing every item of an objective empties exactly its four slots', () => {
        const items = GOLDEN_UNIT_PACK.items.filter((item) => item.learningObjectiveId !== 'past_tense_basic');
        const coverage = summarizeSelectedStudioItems(items, GOLDEN_META);
        const pastTense = coverage.objectives.find((entry) => entry.objectiveId === 'past_tense_basic')!;
        expect(pastTense.counts).toEqual({ practice: 0, 'day-1': 0, 'day-7': 0, transfer: 0 });
        expect(pastTense.missingSlots).toEqual(['practice', 'day-1', 'day-7', 'transfer']);
        expect(coverage.missingSlots.filter((slot) => slot.objectiveId === 'past_tense_basic')).toEqual([
            { objectiveId: 'past_tense_basic', slot: 'practice' },
            { objectiveId: 'past_tense_basic', slot: 'day-1' },
            { objectiveId: 'past_tense_basic', slot: 'day-7' },
            { objectiveId: 'past_tense_basic', slot: 'transfer' }
        ]);
        // No other objective changes.
        coverage.objectives
            .filter((entry) => entry.objectiveId !== 'past_tense_basic')
            .forEach((entry) => expect(entry.counts).toEqual(summarizeOfflineMeasurementCoverage([GOLDEN_UNIT_PACK]).objectives.find((other) => other.objectiveId === entry.objectiveId)!.counts));
        expect(countFilledSlots(coverage)).toEqual({ filled: 9, total: 28 });
        expect(coverage.itemCount).toBe(GOLDEN_UNIT_PACK.items.length - goldenItemsOf('past_tense_basic').length);
    });

    test('honours edits: a re-roled item moves between slots and an unreviewed measurement item stops counting', () => {
        // One practice item re-authored as a 7-day echo moves from practice to day-7.
        const practice = goldenItemsOf('past_tense_basic').find((item) => item.assessmentRole === 'practice')!;
        const reRoled: UnitPackItem = { ...practice, assessmentRole: 'delayed-probe', probeStage: 'day-7', supportLevel: 0, attemptKind: 'review' };
        const items = GOLDEN_UNIT_PACK.items.map((item) => (item.id === practice.id ? reRoled : item));
        const moved = summarizeSelectedStudioItems(items, GOLDEN_META).objectives.find((entry) => entry.objectiveId === 'past_tense_basic')!;
        const stock = summarizeOfflineMeasurementCoverage([GOLDEN_UNIT_PACK]).objectives.find((entry) => entry.objectiveId === 'past_tense_basic')!;
        expect(moved.counts).toEqual({ ...stock.counts, practice: stock.counts.practice - 1, 'day-7': stock.counts['day-7'] + 1 });

        // The chapter's only reading-inference practice item, demoted to unreviewed, no longer fills its slot
        // (the objective already ships without echoes in Chapter 1; the library supplies them).
        const inferencePractice = goldenItemsOf('reading_inference').find((item) => item.assessmentRole === 'practice')!;
        const demoted: UnitPackItem = { ...inferencePractice, reviewerStatus: 'unreviewed' };
        const withDemoted = summarizeSelectedStudioItems(items.map((item) => (item.id === inferencePractice.id ? demoted : item)), GOLDEN_META);
        expect(withDemoted.objectives.find((entry) => entry.objectiveId === 'reading_inference')!.missingSlots).toEqual(['practice', 'day-1', 'day-7']);
        expect(withDemoted.objectives.find((entry) => entry.objectiveId === 'reading_inference')!.counts.practice).toBe(0);
        expect(withDemoted.missingSlots).toContainEqual({ objectiveId: 'reading_inference', slot: 'practice' });
        expect(countFilledSlots(withDemoted)).toEqual({ filled: 12, total: 28 });

        // The same item kept as educator-approved (what the studio editor saves) still fills its practice slot.
        const approved: UnitPackItem = { ...inferencePractice, reviewerStatus: 'educator-approved' };
        const withApproved = summarizeSelectedStudioItems(items.map((item) => (item.id === inferencePractice.id ? approved : item)), GOLDEN_META);
        expect(withApproved.objectives.find((entry) => entry.objectiveId === 'reading_inference')!.missingSlots).toEqual(['day-1', 'day-7']);
        expect(withApproved.objectives.find((entry) => entry.objectiveId === 'reading_inference')!.counts.practice).toBe(1);
    });

    test('counts a duplicated item id once, ignores unknown objectives, and reports an empty selection as 0 / 28', () => {
        const first = GOLDEN_UNIT_PACK.items[0];
        const duplicated = summarizeSelectedStudioItems([first, first, first], GOLDEN_META);
        expect(duplicated.itemCount).toBe(1);
        expect(duplicated.objectives.find((entry) => entry.objectiveId === first.learningObjectiveId)!.counts.practice).toBe(1);
        expect(duplicated.totals.practice).toBe(1);

        // An item filed under an unknown objective counts for nothing, exactly as in the library audit.
        const stray: UnitPackItem = { ...first, id: 'stray-item', learningObjectiveId: 'not-an-objective' as UnitPackItem['learningObjectiveId'] };
        expect(summarizeSelectedStudioItems([first, stray], GOLDEN_META).itemCount).toBe(1);

        const empty = summarizeSelectedStudioItems([], GOLDEN_META);
        expect(empty).toEqual(expect.objectContaining({ packCount: 1, itemCount: 0, complete: false, totals: { practice: 0, 'day-1': 0, 'day-7': 0, transfer: 0 } }));
        expect(empty.missingSlots).toHaveLength(MEASUREMENT_SLOT_TOTAL);
        expect(empty.packs).toEqual([expect.objectContaining({ packId: GOLDEN_UNIT_PACK_ID, itemCount: 0 })]);
        expect(countFilledSlots(empty)).toEqual({ filled: 0, total: 28 });
    });
});

describe('summarizeStarterLibraryWithDraft', () => {
    test('with an untouched chapter it is exactly the stock six-chapter audit: 28 / 28, 6 packs, 124 items', () => {
        const coverage = summarizeStarterLibraryWithDraft(GOLDEN_UNIT_PACK_ID, GOLDEN_UNIT_PACK.items, GOLDEN_UNIT_PACK.title);
        expect(coverage).toEqual(summarizeOfflineMeasurementCoverage());
        expect(coverage).toEqual(expect.objectContaining({ packCount: 6, itemCount: 124, complete: true, missingSlots: [] }));
        expect(countFilledSlots(coverage)).toEqual({ filled: 28, total: 28 });
        expect(coverage.packs.map((pack) => pack.packId)).toEqual(STARTER_UNIT_PACKS.map((meta) => meta.pack.packId));
    });

    test('replaces the chapter being edited in place, keeping chapter order', () => {
        const coverage = summarizeStarterLibraryWithDraft(WHISPERING_HARBOR_PACK_ID, WHISPERING_HARBOR_PACK.items.slice(0, 5), 'My edited harbor');
        expect(coverage.packs.map((pack) => pack.packId)).toEqual([
            GOLDEN_UNIT_PACK_ID,
            MOONLIT_OBSERVATORY_PACK_ID,
            WHISPERING_HARBOR_PACK_ID,
            LANTERN_MARKET_PACK_ID,
            CLOUDBRIDGE_WEATHER_PACK_ID,
            FORGOTTEN_LETTERS_PACK_ID
        ]);
        expect(coverage.packs[2]).toEqual(expect.objectContaining({ packId: WHISPERING_HARBOR_PACK_ID, title: 'My edited harbor', itemCount: 5 }));
        expect(coverage.packs[1]).toEqual(expect.objectContaining({ title: MOONLIT_OBSERVATORY_PACK.title, itemCount: MOONLIT_OBSERVATORY_PACK.items.length }));
        expect(coverage.itemCount).toBe(124 - WHISPERING_HARBOR_PACK.items.length + 5);
    });

    test('reflects the live selection honestly: emptying Chapter 1 leaves only its unique 7-day past-tense echo open (27 / 28)', () => {
        const coverage = summarizeStarterLibraryWithDraft(GOLDEN_UNIT_PACK_ID, [], GOLDEN_UNIT_PACK.title);
        expect(coverage.complete).toBe(false);
        expect(coverage.missingSlots).toEqual([{ objectiveId: 'past_tense_basic', slot: 'day-7' }]);
        expect(countFilledSlots(coverage)).toEqual({ filled: 27, total: 28 });
        expect(coverage.itemCount).toBe(124 - GOLDEN_UNIT_PACK.items.length);
        expect(coverage.packs[0]).toEqual(expect.objectContaining({ packId: GOLDEN_UNIT_PACK_ID, itemCount: 0 }));
    });

    test('layers a custom pack beside the six chapters (draft first) and counts what it adds', () => {
        const custom = summarizeStarterLibraryWithDraft('my-past-booster', GOLDEN_UNIT_PACK.items, 'My Past Tense Booster');
        expect(custom.packCount).toBe(7);
        expect(custom.itemCount).toBe(124 + GOLDEN_UNIT_PACK.items.length);
        expect(custom.packs.map((pack) => pack.packId)).toEqual(['my-past-booster', ...STARTER_UNIT_PACKS.map((meta) => meta.pack.packId)]);
        expect(custom.packs[0]).toEqual(expect.objectContaining({ title: 'My Past Tense Booster', itemCount: GOLDEN_UNIT_PACK.items.length }));
        expect(custom.complete).toBe(true);
        expect(countFilledSlots(custom)).toEqual({ filled: 28, total: 28 });
        // Chapter 1 itself stays in the library untouched for a custom draft.
        expect(custom.packs[1]).toEqual(expect.objectContaining({ packId: GOLDEN_UNIT_PACK_ID, itemCount: GOLDEN_UNIT_PACK.items.length }));

        const emptyCustom = summarizeStarterLibraryWithDraft('my-past-booster', [], 'My Past Tense Booster');
        expect(emptyCustom).toEqual(expect.objectContaining({ packCount: 7, itemCount: 124, complete: true }));
        expect(emptyCustom.packs[0]).toEqual(expect.objectContaining({ packId: 'my-past-booster', itemCount: 0 }));
    });
});

describe('countFilledSlots', () => {
    test('is total minus the missing slots for the library, each chapter, and an empty selection', () => {
        expect(countFilledSlots(summarizeOfflineMeasurementCoverage())).toEqual({ filled: 28, total: 28 });
        expect(countFilledSlots(summarizeOfflineMeasurementCoverage([GOLDEN_UNIT_PACK]))).toEqual({ filled: 13, total: 28 });
        expect(countFilledSlots(summarizeOfflineMeasurementCoverage([MOONLIT_OBSERVATORY_PACK]))).toEqual({ filled: 11, total: 28 });
        expect(countFilledSlots(summarizeOfflineMeasurementCoverage([WHISPERING_HARBOR_PACK]))).toEqual({ filled: 11, total: 28 });
        expect(countFilledSlots(summarizeOfflineMeasurementCoverage(STARTER_UNIT_PACKS.map((meta) => meta.pack).filter((pack) => pack.packId === LANTERN_MARKET_PACK_ID)))).toEqual({ filled: 20, total: 28 });
        // The Bridge chapters alone are depth, not completeness: each fills 13 slots, together 15, and the matrix still misses 13.
        expect(countFilledSlots(summarizeOfflineMeasurementCoverage(STARTER_UNIT_PACKS.filter((meta) => meta.track === 'foundations').map((meta) => meta.pack)))).toEqual({ filled: 28, total: 28 });
        expect(countFilledSlots(summarizeOfflineMeasurementCoverage(STARTER_UNIT_PACKS.filter((meta) => meta.track === 'bridge').map((meta) => meta.pack)))).toEqual({ filled: 15, total: 28 });
        expect(countFilledSlots(summarizeOfflineMeasurementCoverage([]))).toEqual({ filled: 0, total: 28 });
    });
});

describe('countPackContribution', () => {
    test('pins how many objectives and slots each built-in chapter contributes', () => {
        const library = summarizeOfflineMeasurementCoverage();
        expect(library.packs.map((pack) => ({ packId: pack.packId, ...countPackContribution(pack) }))).toEqual([
            { packId: GOLDEN_UNIT_PACK_ID, objectives: 7, slots: 13 },
            { packId: MOONLIT_OBSERVATORY_PACK_ID, objectives: 7, slots: 11 },
            { packId: WHISPERING_HARBOR_PACK_ID, objectives: 7, slots: 11 },
            { packId: LANTERN_MARKET_PACK_ID, objectives: 7, slots: 20 },
            { packId: CLOUDBRIDGE_WEATHER_PACK_ID, objectives: 7, slots: 13 },
            { packId: FORGOTTEN_LETTERS_PACK_ID, objectives: 7, slots: 13 }
        ]);
        // The chapters overlap on purpose: 81 slot-fillings across six chapters tile the 28 slots with
        // redundancy (the four Foundations chapters alone already tile it 55 times over), which is why the complete
        // matrix is a property of the library, not of any chapter.
        expect(library.packs.reduce((sum, pack) => sum + countPackContribution(pack).slots, 0)).toBe(81);
    });

    test('reports nothing for an emptied chapter and is defensive about missing objective entries', () => {
        const emptied = summarizeSelectedStudioItems([], GOLDEN_META).packs[0];
        expect(countPackContribution(emptied)).toEqual({ objectives: 0, slots: 0 });
        expect(countPackContribution({ ...emptied, objectives: {} as typeof emptied.objectives })).toEqual({ objectives: 0, slots: 0 });
    });
});
