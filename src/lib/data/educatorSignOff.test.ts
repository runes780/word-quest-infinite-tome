import {
    ITEM_QUALITY_CHECK_IDS,
    applyEducatorSignOffToItems,
    hasBilingualCoaching,
    inspectStudioItemForSignOff,
    isBlockingSignOffCheck,
    resolveItemGremlin,
    summarizePackSignOff,
    type ItemQualityCheckId
} from './educatorSignOff';
import { GOLDEN_UNIT_PACK } from './goldenUnitPack';
import { STARTER_UNIT_PACKS, STARTER_UNIT_PACK_ITEM_COUNT } from './starterUnitPacks';
import type { UnitPackItem } from './unitPack';
import type { GremlinId } from './gremlins';

const ORIGINAL = GOLDEN_UNIT_PACK.items.find((item) => item.id === 'past-visited-spot-fix')!;

/** A delayed-probe item from the Golden Pack, used to exercise the measurement audit. */
const PROBE = GOLDEN_UNIT_PACK.items.find((item) => item.assessmentRole === 'delayed-probe')!;
const TRANSFER = GOLDEN_UNIT_PACK.items.find((item) => item.assessmentRole === 'transfer')!;

const checkById = (item: UnitPackItem, id: ItemQualityCheckId) => {
    const check = inspectStudioItemForSignOff(item).checks.find((candidate) => candidate.id === id);
    if (!check) throw new Error(`missing check ${id}`);
    return check;
};

/** A copy of an item with one optional field removed entirely (not merely set to `undefined`). */
function without<T extends object, K extends keyof T>(value: T, key: K): T {
    const copy = { ...value };
    delete copy[key];
    return copy;
}

describe('educatorSignOff · inspectStudioItemForSignOff', () => {
    test('returns the five checks in a pinned order, and every built-in Golden Pack practice item passes all of them', () => {
        const inspection = inspectStudioItemForSignOff(ORIGINAL);
        expect(inspection.checks.map((check) => check.id)).toEqual(ITEM_QUALITY_CHECK_IDS);
        expect(inspection.checks.every((check) => check.passed)).toBe(true);
        expect(inspection.blockingIssues).toEqual([]);
        expect(inspection.readyToApprove).toBe(true);
        // Every check is bilingual and never empty.
        inspection.checks.forEach((check) => {
            expect(check.detail.length).toBeGreaterThan(10);
            expect(check.detailZh.length).toBeGreaterThan(4);
        });
        expect(checkById(ORIGINAL, 'no-stem-leak')).toEqual(expect.objectContaining({
            passed: true,
            detail: 'The stem never prints the answer "visited".',
            detailZh: '题干没有印出答案“visited”。'
        }));
        expect(checkById(ORIGINAL, 'distractor-coaching')).toEqual(expect.objectContaining({
            passed: true,
            detail: 'All 3 wrong options have bilingual coaching.'
        }));
        expect(checkById(ORIGINAL, 'gremlin-tagged')).toEqual(expect.objectContaining({ passed: true, detail: 'Attached: Clock-Thief Gremlin.' }));
        expect(checkById(ORIGINAL, 'measurement-context')).toEqual(expect.objectContaining({ passed: true, detail: 'Practice item: no measurement context is required for approval.' }));
        // Deterministic: the same item inspects to the same checklist, twice.
        expect(inspectStudioItemForSignOff(ORIGINAL)).toEqual(inspection);
    });

    test('no-stem-leak blocks a grammar stem that prints its answer and explains the fix in both languages', () => {
        const leaky: UnitPackItem = { ...ORIGINAL, question: 'Yesterday, Mia visited (visit) the clockwork library. Choose the correct past-tense verb.' };
        const inspection = inspectStudioItemForSignOff(leaky);
        expect(checkById(leaky, 'no-stem-leak')).toEqual({
            id: 'no-stem-leak',
            passed: false,
            detail: 'The stem prints the answer "visited". A grammar-form stem must offer the base form or a clue instead.',
            detailZh: '题干直接印出了答案“visited”。语法形式题的题干应给出动词原形或线索。'
        });
        expect(inspection.blockingIssues.map((check) => check.id)).toEqual(['no-stem-leak']);
        expect(inspection.readyToApprove).toBe(false);
    });

    test('no-stem-leak is not applicable to reading and vocabulary items, whose stem may quote the passage', () => {
        const reading = GOLDEN_UNIT_PACK.items.find((item) => item.learningObjectiveId === 'reading_detail')!;
        const inference = GOLDEN_UNIT_PACK.items.find((item) => item.learningObjectiveId === 'reading_inference')!;
        const vocab = GOLDEN_UNIT_PACK.items.find((item) => item.type === 'vocab')!;
        [reading, inference, vocab].forEach((item) => {
            const check = checkById(item, 'no-stem-leak');
            expect(check.passed).toBe(true);
            expect(check.detail).toMatch(/^Not a grammar-form objective \(.+\), so the stem may quote the passage or the target word\.$/);
            expect(check.detailZh).toMatch(/^不是语法形式目标（.+），题干可以引用原文或目标词。$/);
        });
    });

    test('no-hint-leak blocks a hint that prints the answer, passes a clean hint, and is trivially clean without a hint', () => {
        const leaky: UnitPackItem = { ...ORIGINAL, hint: 'The answer is visited.' };
        expect(checkById(leaky, 'no-hint-leak')).toEqual({
            id: 'no-hint-leak',
            passed: false,
            detail: 'The hint prints the answer "visited". Point to the clue instead.',
            detailZh: '提示印出了答案“visited”。请改为指向线索。'
        });
        expect(inspectStudioItemForSignOff(leaky).blockingIssues.map((check) => check.id)).toEqual(['no-hint-leak']);
        expect(inspectStudioItemForSignOff(leaky).readyToApprove).toBe(false);

        expect(checkById(ORIGINAL, 'no-hint-leak')).toEqual(expect.objectContaining({ passed: true, detail: 'The hint does not print the answer "visited".' }));
        expect(checkById(without(ORIGINAL, 'hint'), 'no-hint-leak')).toEqual({
            id: 'no-hint-leak',
            passed: true,
            detail: 'No hint, so nothing can give the answer away.',
            detailZh: '没有提示，不会泄露答案。'
        });
    });

    test('distractor-coaching names the uncoached wrong options but never blocks approval', () => {
        const partial: UnitPackItem = {
            ...ORIGINAL,
            distractorFeedback: {
                visits: ORIGINAL.distractorFeedback!.visits,
                visit: { causeTag: 'tense_confusion', tip: 'Visit is the base form.' }
            }
        };
        const check = checkById(partial, 'distractor-coaching');
        expect(check.passed).toBe(false);
        expect(check.detail).toBe('Bilingual coaching covers 1 of 3 wrong options. No bilingual tip for “visit”, “visiting”.');
        expect(check.detailZh).toBe('3 个错误选项中有 1 个有双语辅导。以下选项没有双语提示：“visit”、“visiting”。');
        const inspection = inspectStudioItemForSignOff(partial);
        expect(inspection.blockingIssues).toEqual([]);
        expect(inspection.readyToApprove).toBe(true);

        // A coaching entry aimed at the answer or a non-option is simply ignored, exactly as the sanitizer would.
        const stray: UnitPackItem = { ...ORIGINAL, distractorFeedback: { ...ORIGINAL.distractorFeedback!, visited: { tip: 'x', tipZh: 'y' }, nonsense: { tip: 'x', tipZh: 'y' } } };
        expect(checkById(stray, 'distractor-coaching').passed).toBe(true);
        expect(hasBilingualCoaching(undefined)).toBe(false);
        expect(hasBilingualCoaching({ tip: 'only english' })).toBe(false);
        expect(hasBilingualCoaching({ tip: 'tip', tipZh: '  ' })).toBe(false);
        expect(hasBilingualCoaching({ tip: 'tip', tipZh: '提示' })).toBe(true);
    });

    test('gremlin-tagged accepts an attached Gremlin, one resolved from the objective, and one carried by a Spot & Fix payload; it flags an unknown id', () => {
        // The authored item names its Gremlin.
        expect(resolveItemGremlin(ORIGINAL)).toEqual(expect.objectContaining({ source: 'attached', gremlin: expect.objectContaining({ id: 'clock-thief' }) }));
        // Without the item-level id, a Spot & Fix sentence still names its own Gremlin.
        const bare: UnitPackItem = without(ORIGINAL, 'gremlinId');
        const fromPayload = checkById(bare, 'gremlin-tagged');
        expect(fromPayload).toEqual(expect.objectContaining({ passed: true, detail: 'Attached to the Spot & Fix sentence: Clock-Thief Gremlin.', detailZh: '已挂载在排雷修复句上：时光偷词怪。' }));
        expect(resolveItemGremlin(bare).source).toBe('payload');

        // An item with neither falls back to the Gremlin that owns its objective.
        const listenFirst = GOLDEN_UNIT_PACK.items.find((item) => item.interactionPayload?.kind === 'listen-first' && item.learningObjectiveId === 'past_tense_basic')!;
        const plain = without(listenFirst, 'gremlinId');
        const resolved = checkById(plain, 'gremlin-tagged');
        expect(resolved).toEqual(expect.objectContaining({ passed: true, detail: 'Resolved from the objective: Clock-Thief Gremlin.', detailZh: '由目标自动匹配：时光偷词怪。' }));
        expect(resolveItemGremlin(plain)).toEqual(expect.objectContaining({ source: 'objective' }));

        // A Spot & Fix payload naming a different, valid Gremlin is honoured too.
        const payloadOnly: UnitPackItem = { ...bare, interactionPayload: { ...ORIGINAL.interactionPayload!, gremlinId: 'signpost' as GremlinId } };
        expect(resolveItemGremlin(payloadOnly)).toEqual(expect.objectContaining({ source: 'payload', gremlin: expect.objectContaining({ id: 'signpost' }) }));
        // No Gremlin at all (no id, no mechanic payload, an objective outside the catalog): an advisory, never a veto.
        const withoutPayload = without(bare, 'interactionPayload');
        const orphan: UnitPackItem = { ...withoutPayload, learningObjectiveId: 'unknown_objective' as UnitPackItem['learningObjectiveId'] };
        expect(resolveItemGremlin(orphan).source).toBe('none');
        expect(checkById(orphan, 'gremlin-tagged')).toEqual(expect.objectContaining({ passed: false, detail: 'No Gremlin owns the objective Core English Skill.' }));
        expect(inspectStudioItemForSignOff(orphan).readyToApprove).toBe(true);

        const invalid: UnitPackItem = { ...ORIGINAL, gremlinId: 'not-a-gremlin' as GremlinId };
        const flagged = checkById(invalid, 'gremlin-tagged');
        expect(flagged.passed).toBe(false);
        expect(flagged.detail).toBe('Unknown Gremlin id "not-a-gremlin". Fix it, or clear it to use Clock-Thief Gremlin.');
        // Advisory: an unknown Gremlin never vetoes approval on its own.
        expect(inspectStudioItemForSignOff(invalid).readyToApprove).toBe(true);
    });

    test('measurement-context confirms a valid Memory Echo and Transfer item', () => {
        expect(PROBE.probeStage).toBeDefined();
        const probeCheck = checkById(PROBE, 'measurement-context');
        expect(probeCheck.passed).toBe(true);
        expect(probeCheck.detail).toBe(`Memory echo (${PROBE.probeStage === 'day-7' ? '7d' : '24h'}): independent (support level 0), context "${PROBE.contextId}".`);
        expect(probeCheck.detailZh).toMatch(/^记忆回声（(24 小时|7 天)）：独立作答（支架等级 0），语境“.+”。$/);

        const transferCheck = checkById(TRANSFER, 'measurement-context');
        expect(transferCheck.passed).toBe(true);
        expect(transferCheck.detail).toBe(`Transfer (${TRANSFER.transferDistance}): independent (support level 0), context "${TRANSFER.contextId}".`);
        expect(inspectStudioItemForSignOff(PROBE).readyToApprove).toBe(true);
        expect(inspectStudioItemForSignOff(TRANSFER).readyToApprove).toBe(true);
    });

    test('measurement-context blocks a measurement item that is supported, unanchored, or has an invalid stage or distance', () => {
        const supported: UnitPackItem = { ...PROBE, supportLevel: 1 };
        expect(checkById(supported, 'measurement-context')).toEqual(expect.objectContaining({
            passed: false,
            detail: 'Not valid measurement evidence: the support level is 1, but a measurement item must be independent (0).',
            detailZh: '不能作为有效的测量证据：支架等级为 1，而测量题必须独立作答（0）。'
        }));
        expect(inspectStudioItemForSignOff(supported).readyToApprove).toBe(false);

        const unanchored: UnitPackItem = { ...TRANSFER, contextId: '   ' };
        expect(checkById(unanchored, 'measurement-context').detail).toBe('Not valid measurement evidence: the context id is empty.');

        const noStage: UnitPackItem = { ...PROBE, probeStage: undefined };
        expect(checkById(noStage, 'measurement-context').detail).toBe('Not valid measurement evidence: the probe stage is missing or invalid (it must be day-1 or day-7).');

        const sameContext: UnitPackItem = { ...TRANSFER, transferDistance: 'same-context' };
        expect(checkById(sameContext, 'measurement-context').detail).toBe('Not valid measurement evidence: the transfer distance is "same-context", but a transfer item needs near or far.');

        // Every problem is listed at once, in a stable order, so the educator sees the whole picture.
        const broken: UnitPackItem = { ...PROBE, supportLevel: 2, contextId: '', probeStage: undefined };
        const check = checkById(broken, 'measurement-context');
        expect(check.detail).toBe('Not valid measurement evidence: the support level is 2, but a measurement item must be independent (0); the context id is empty; the probe stage is missing or invalid (it must be day-1 or day-7).');
        expect(check.detailZh).toBe('不能作为有效的测量证据：支架等级为 2，而测量题必须独立作答（0）；语境编号为空；探测阶段缺失或无效（应为 day-1 或 day-7）。');
        expect(inspectStudioItemForSignOff(broken).blockingIssues.map((candidate) => candidate.id)).toEqual(['measurement-context']);

        // A practice item never needs a measurement context, whatever its support level.
        expect(checkById({ ...ORIGINAL, supportLevel: 3 }, 'measurement-context').passed).toBe(true);
    });

    test('every one of the 124 built-in starter items is ready to approve (zero blocking issues across all six chapters), and both Bridge chapters pass every advisory too', () => {
        const every = STARTER_UNIT_PACKS.flatMap((meta) => meta.pack.items.map((item) => ({ chapter: meta.chapterNumber, track: meta.track, item })));
        expect(every).toHaveLength(STARTER_UNIT_PACK_ITEM_COUNT);
        expect(STARTER_UNIT_PACK_ITEM_COUNT).toBe(124);
        expect(STARTER_UNIT_PACKS.map((meta) => meta.pack.items.length)).toEqual([23, 18, 18, 25, 20, 20]);
        const notReady = every.filter(({ item }) => !inspectStudioItemForSignOff(item).readyToApprove);
        expect(notReady.map(({ chapter, item }) => `chapter ${chapter}: ${item.id}`)).toEqual([]);
        every.forEach(({ item }) => {
            const inspection = inspectStudioItemForSignOff(item);
            expect(inspection.checks).toHaveLength(5);
            expect(inspection.blockingIssues).toEqual([]);
            inspection.checks.forEach((check) => {
                expect(check.detail).not.toMatch(/\b(?:undefined|NaN)\b/);
                expect(check.detailZh).not.toMatch(/\b(?:undefined|NaN)\b/);
            });
        });
        // The Bridge chapters (V4 / R05) are held to the stricter bar: bilingual coaching on every wrong option and a Gremlin on every item,
        // Sentence Builders included, so both advisories pass on all forty items.
        const bridge = every.filter(({ track }) => track === 'bridge');
        expect(bridge).toHaveLength(40);
        const advisoryMisses = bridge.filter(({ item }) => inspectStudioItemForSignOff(item).checks.some((check) => !check.passed));
        expect(advisoryMisses.map(({ item }) => item.id)).toEqual([]);
    });

    test('pins which checks veto approval', () => {
        expect(ITEM_QUALITY_CHECK_IDS.filter((id) => isBlockingSignOffCheck(id))).toEqual(['no-stem-leak', 'no-hint-leak', 'measurement-context']);
        expect(ITEM_QUALITY_CHECK_IDS.filter((id) => !isBlockingSignOffCheck(id))).toEqual(['distractor-coaching', 'gremlin-tagged']);
    });
});

describe('educatorSignOff · summarizePackSignOff (the honesty rule)', () => {
    const items = GOLDEN_UNIT_PACK.items.slice(0, 4);
    const keyOf = (item: UnitPackItem) => item.id;
    const keys = (...ids: string[]) => new Set(ids);

    test('an empty selection is never approved and reads as system-reviewed', () => {
        expect(summarizePackSignOff([], new Set(), keyOf)).toEqual({ total: 0, approvedCount: 0, remainingCount: 0, allApproved: false, packReviewerStatus: 'system-reviewed' });
    });

    test('a partial approval never upgrades the pack, and keys matching no item never count', () => {
        expect(summarizePackSignOff(items, keys(items[0].id), keyOf)).toEqual({ total: 4, approvedCount: 1, remainingCount: 3, allApproved: false, packReviewerStatus: 'system-reviewed' });
        const strayKeys = new Set([...items.slice(0, 3).map(keyOf), 'not-an-item', 'constructor']);
        expect(summarizePackSignOff(items, strayKeys, keyOf)).toEqual({ total: 4, approvedCount: 3, remainingCount: 1, allApproved: false, packReviewerStatus: 'system-reviewed' });
    });

    test('the pack becomes educator-approved only when every single item is explicitly approved', () => {
        const summary = summarizePackSignOff(items, keys(...items.map(keyOf)), keyOf);
        expect(summary).toEqual({ total: 4, approvedCount: 4, remainingCount: 0, allApproved: true, packReviewerStatus: 'educator-approved' });
        // One short is one short.
        expect(summarizePackSignOff(items, keys(...items.slice(0, 3).map(keyOf)), keyOf).allApproved).toBe(false);
    });

    test('preserves educator-edited when any item carries it and the pack is not fully approved', () => {
        const edited: UnitPackItem[] = [{ ...items[0], reviewerStatus: 'educator-edited' }, items[1], items[2], items[3]];
        expect(summarizePackSignOff(edited, new Set(), keyOf).packReviewerStatus).toBe('educator-edited');
        expect(summarizePackSignOff(edited, keys(items[1].id), keyOf).packReviewerStatus).toBe('educator-edited');
        // An item the editor already promoted does not, by itself, sign the pack off.
        const promoted: UnitPackItem[] = items.map((item, index) => (index < 3 ? { ...item, reviewerStatus: 'educator-approved' as const } : item));
        const summary = summarizePackSignOff(promoted, new Set(), keyOf);
        expect(summary.approvedCount).toBe(0);
        expect(summary.allApproved).toBe(false);
        expect(summary.packReviewerStatus).toBe('system-reviewed');
    });

    test('uses the caller\'s key function, so approval follows the studio key rather than the authored id', () => {
        const keyed = (item: UnitPackItem, index: number) => `starter-golden-${index}-${item.id}`;
        const approved = new Set([`starter-golden-1-${items[1].id}`, `starter-golden-3-${items[3].id}`]);
        expect(summarizePackSignOff(items, approved, keyed)).toEqual(expect.objectContaining({ approvedCount: 2, remainingCount: 2, allApproved: false }));
        expect(summarizePackSignOff(items, new Set(items.map(keyed)), keyed).allApproved).toBe(true);
    });
});

describe('educatorSignOff · applyEducatorSignOffToItems', () => {
    const items = GOLDEN_UNIT_PACK.items.slice(0, 3);
    const entries = items.map((item, index) => ({ key: `k${index}`, item }));

    test('stamps exactly the approved items and leaves every other status untouched', () => {
        const edited: UnitPackItem = { ...items[2], reviewerStatus: 'educator-edited' };
        const result = applyEducatorSignOffToItems([{ key: 'a', item: items[0] }, { key: 'b', item: items[1] }, { key: 'c', item: edited }], new Set(['a']));
        expect(result.map((item) => item.reviewerStatus)).toEqual(['educator-approved', 'system-reviewed', 'educator-edited']);
        // Untouched items are the very same objects, not copies: nothing else about them changed.
        expect(result[1]).toBe(items[1]);
        expect(result[2]).toBe(edited);
        expect(result[0]).not.toBe(items[0]);
        expect({ ...result[0], reviewerStatus: 'system-reviewed' }).toEqual(items[0]);
    });

    test('an empty or stray approval set changes nothing', () => {
        expect(applyEducatorSignOffToItems(entries, new Set())).toEqual(items);
        expect(applyEducatorSignOffToItems(entries, new Set(['nope']))).toEqual(items);
        expect(applyEducatorSignOffToItems([], new Set(['nope']))).toEqual([]);
    });

    test('an approval adds no field and stores zero personal data', () => {
        const result = applyEducatorSignOffToItems(entries, new Set(entries.map((entry) => entry.key)));
        result.forEach((item, index) => {
            expect(Object.keys(item).sort()).toEqual(Object.keys(items[index]).sort());
            expect(item).toEqual({ ...items[index], reviewerStatus: 'educator-approved' });
        });
        const json = JSON.stringify(result);
        expect(json).not.toMatch(/teacher|email|school|ipAddress|device|approvedBy|name/i);
        expect(Object.keys(result[0])).not.toContain('approvedBy');
    });
});
