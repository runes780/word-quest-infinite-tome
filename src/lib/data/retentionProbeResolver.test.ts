import type { LearningEvent } from '@/db/db';
import type { Monster } from '@/store/gameStore';
import { buildAnswerLearningEvidence } from '@/store/modules/answerLearningEvidence';
import { buildReviewedUnitPack, type ReviewedUnitPack, type UnitPackMonster } from './unitPack';
import { GOLDEN_UNIT_PACK, GOLDEN_UNIT_PACK_ID } from './goldenUnitPack';
import {
    MOONLIT_OBSERVATORY_PACK,
    MOONLIT_OBSERVATORY_PACK_ID,
    STARTER_UNIT_PACK_ITEM_COUNT,
    WHISPERING_HARBOR_PACK,
    WHISPERING_HARBOR_PACK_ID,
    LANTERN_MARKET_PACK,
    LANTERN_MARKET_PACK_ID,
    CLOUDBRIDGE_WEATHER_PACK,
    CLOUDBRIDGE_WEATHER_PACK_ID,
    FORGOTTEN_LETTERS_PACK,
    FORGOTTEN_LETTERS_PACK_ID
} from './starterUnitPacks';
import { setActiveUnitPack } from './learningRunAdapter';
import { buildDueRetentionProbes, type DueRetentionProbe } from './retentionProbes';
import { distinctIndependentItemCount, sealTierForObjective } from './storyCodex';
import { LEARNING_OBJECTIVES, type LearningObjectiveId } from './learningObjectives';
import { CONTROLLED_CONTENT_PACK_ID } from './controlledContentPack';
import {
    DEFAULT_MEMORY_ECHO_LIMIT,
    buildMemoryEchoLaunch,
    measurementSlotForItem,
    resolveRetentionProbeItem,
    summarizeOfflineMeasurementCoverage,
    type ResolvedRetentionProbe
} from './retentionProbeResolver';

/**
 * Cross-Pack Memory Echo resolver (Pedagogy V3 / Q01).
 *
 * Everything below is synthetic and public-safe. The suite pins the non-negotiables (tier order,
 * exact role + stage + objective, reviewer gate, zero promotion, context isolation, zero support),
 * the family bookkeeping that lets a stand-in close the scheduled probe, the end-to-end answer
 * path through the real store evidence builder into `buildDueRetentionProbes` and the Gold Seal
 * ledger, the Memory Echo launch, and the offline coverage audit.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const T0 = Date.parse('2026-07-01T08:00:00Z');
const EIGHT_DAYS_LATER = T0 + 8 * DAY_MS;

const WATERS = 'family_present_routine_waters';
const OPENS = 'family_present_routine_opens';
const WATERS_EQUIV = 'equiv_present_routine_waters_s';
const OPENS_EQUIV = 'equiv_present_routine_opens_s';
const TOOK = 'family_past_irregular_took';
const TOOK_EQUIV = 'equiv_past_irregular_take_took';
// Controlled-pack context ids are `<familyId>_context_<variant>` (the calm family id already ends in `_context`).
const CALM_PRACTICE_CONTEXT = 'family_vocab_calm_context_context_1';
const CALM_DAY1_CONTEXT = 'family_vocab_calm_context_context_2';
const CALM_DAY7_CONTEXT = 'family_vocab_calm_context_context_3';

// --- Fixtures -------------------------------------------------------------------

interface SyntheticItemInput {
    id: string;
    familyId: string;
    equivalenceGroup: string;
    contextId: string;
    role: 'practice' | 'delayed-probe' | 'transfer';
    stage?: 'day-1' | 'day-7';
}

function syntheticItem(input: SyntheticItemInput) {
    const opens = input.familyId === OPENS;
    return {
        id: input.id,
        type: 'grammar' as const,
        question: opens
            ? 'At dawn, the glasshouse ___ (open) its silver doors. Which verb completes the sentence?'
            : 'Every morning, Sam ___ (water) the seedlings. Choose the correct verb form.',
        options: opens ? ['opens', 'open', 'opened', 'opening'] : ['waters', 'water', 'watered', 'watering'],
        correctAnswer: opens ? 'opens' : 'waters',
        explanation: 'One person in a daily routine, so the verb needs an -s.',
        hint: 'Check who or what does the action.',
        skillTag: 'present_simple:synthetic',
        difficulty: 'medium' as const,
        questionMode: 'choice' as const,
        learningObjectiveId: 'present_simple' as const,
        assessmentRole: input.role,
        probeStage: input.stage,
        transferDistance: input.role === 'transfer' ? 'near' as const : undefined,
        reviewerStatus: 'system-reviewed' as const,
        supportLevel: (input.role === 'practice' ? 1 : 0) as 0 | 1,
        sourceContextSpan: 'Synthetic routine sentence.',
        itemFamilyId: input.familyId,
        contextId: input.contextId,
        equivalenceGroup: input.equivalenceGroup
    };
}

const CUSTOM_PACK: ReviewedUnitPack = buildReviewedUnitPack({
    packId: 'resolver-test-pack',
    title: 'Resolver Test Pack',
    reviewerStatus: 'system-reviewed',
    createdAt: '2026-07-01T00:00:00.000Z',
    items: [
        syntheticItem({ id: 'test-waters-day-1', familyId: WATERS, equivalenceGroup: WATERS_EQUIV, contextId: 'test_present_waters_context_9', role: 'delayed-probe', stage: 'day-1' }),
        syntheticItem({ id: 'test-waters-day-7', familyId: WATERS, equivalenceGroup: WATERS_EQUIV, contextId: 'test_present_waters_context_8', role: 'delayed-probe', stage: 'day-7' }),
        syntheticItem({ id: 'test-opens-day-1', familyId: OPENS, equivalenceGroup: OPENS_EQUIV, contextId: 'test_present_opens_context_9', role: 'delayed-probe', stage: 'day-1' }),
        syntheticItem({ id: 'test-waters-practice', familyId: WATERS, equivalenceGroup: WATERS_EQUIV, contextId: 'test_present_waters_context_1', role: 'practice' }),
        syntheticItem({ id: 'test-waters-transfer', familyId: WATERS, equivalenceGroup: WATERS_EQUIV, contextId: 'test_present_waters_context_7', role: 'transfer' })
    ]
});

/** A pack whose only present-simple day-1 probe sits in the original learning context. */
const ONLY_ORIGINAL_CONTEXT_PACK: ReviewedUnitPack = buildReviewedUnitPack({
    packId: 'resolver-only-original-pack',
    title: 'Only Original Context Pack',
    reviewerStatus: 'system-reviewed',
    createdAt: '2026-07-01T00:00:00.000Z',
    items: [
        syntheticItem({ id: 'only-waters-day-1', familyId: WATERS, equivalenceGroup: WATERS_EQUIV, contextId: 'test_present_waters_context_9', role: 'delayed-probe', stage: 'day-1' }),
        syntheticItem({ id: 'only-waters-practice', familyId: WATERS, equivalenceGroup: WATERS_EQUIV, contextId: 'test_present_waters_context_1', role: 'practice' }),
        syntheticItem({ id: 'only-waters-transfer', familyId: WATERS, equivalenceGroup: WATERS_EQUIV, contextId: 'test_present_waters_context_7', role: 'transfer' })
    ]
});

/** Practice and transfer items of the family, but no probe at all. */
const NO_PROBE_PACK: ReviewedUnitPack = buildReviewedUnitPack({
    packId: 'resolver-no-probe-pack',
    title: 'No Probe Pack',
    reviewerStatus: 'system-reviewed',
    createdAt: '2026-07-01T00:00:00.000Z',
    items: [
        syntheticItem({ id: 'noprobe-waters-practice', familyId: WATERS, equivalenceGroup: WATERS_EQUIV, contextId: 'noprobe_present_waters_context_1', role: 'practice' }),
        syntheticItem({ id: 'noprobe-waters-transfer', familyId: WATERS, equivalenceGroup: WATERS_EQUIV, contextId: 'noprobe_present_waters_context_7', role: 'transfer' }),
        syntheticItem({ id: 'noprobe-opens-practice', familyId: OPENS, equivalenceGroup: OPENS_EQUIV, contextId: 'noprobe_present_opens_context_1', role: 'practice' })
    ]
});

function withItem(pack: ReviewedUnitPack, itemId: string, patch: Partial<ReviewedUnitPack['items'][number]>): ReviewedUnitPack {
    return { ...pack, items: pack.items.map((item) => (item.id === itemId ? { ...item, ...patch } : item)) };
}

function probe(overrides: Partial<DueRetentionProbe> = {}): DueRetentionProbe {
    return {
        probeId: `probe_day-1_${WATERS}`,
        stage: 'day-1',
        objectiveId: 'present_simple',
        itemFamilyId: WATERS,
        equivalenceGroup: WATERS_EQUIV,
        originalContextId: 'observatory_present_waters_context_1',
        sourceEventAt: T0,
        scheduledFor: T0 + DAY_MS,
        overdueMs: 7 * DAY_MS,
        priorFailedAttempts: 0,
        ...overrides
    };
}

const tookProbe = (overrides: Partial<DueRetentionProbe> = {}): DueRetentionProbe => probe({
    probeId: `probe_day-1_${TOOK}`,
    objectiveId: 'past_tense_basic',
    itemFamilyId: TOOK,
    equivalenceGroup: TOOK_EQUIV,
    originalContextId: 'harbor_past_took_context_1',
    ...overrides
});

/** A reviewed, independent, correct practice answer: the only kind of event that schedules a probe. */
function baselineEvent(overrides: Partial<LearningEvent> = {}): LearningEvent {
    return {
        eventType: 'answer',
        source: 'battle',
        timestamp: T0,
        result: 'correct',
        learningObjectiveId: 'present_simple',
        itemFamilyId: WATERS,
        equivalenceGroup: WATERS_EQUIV,
        contextId: 'observatory_present_waters_context_1',
        assessmentRole: 'practice',
        reviewerStatus: 'system-reviewed',
        evidenceStrength: 'independent',
        supportLevel: 1,
        ...overrides
    };
}

const harborTookBaseline = (): LearningEvent => baselineEvent({
    learningObjectiveId: 'past_tense_basic',
    itemFamilyId: TOOK,
    equivalenceGroup: TOOK_EQUIV,
    contextId: 'harbor_past_took_context_1'
});

/** Answers a resolved monster through the real store evidence builder, exactly as the battle would record it. */
function answerEvent(monster: Monster, timestamp: number, overrides: Partial<Parameters<typeof buildAnswerLearningEvidence>[0]> = {}): LearningEvent {
    const evidence = buildAnswerLearningEvidence({
        question: monster,
        selectedOption: monster.correctAnswer,
        result: 'correct',
        questionHash: `hash_${monster.id}`,
        responseLatencyMs: 1500,
        source: 'srs',
        isCritical: false,
        ...overrides
    });
    return { ...evidence.learningEvent, timestamp } as LearningEvent;
}

const packItemIdOf = (item: ResolvedRetentionProbe | null): string | undefined => (item?.monster as UnitPackMonster | undefined)?.packItemId;

/** Unwraps a resolution the test asserts must succeed; a `null` here is a failure with a clear message. */
function must<T>(value: T | null | undefined, label = 'resolution'): T {
    if (value === null || value === undefined) throw new Error(`Expected ${label} to succeed.`);
    return value;
}

// --- Resolver -------------------------------------------------------------------

describe('resolveRetentionProbeItem · tier order', () => {
    beforeEach(() => setActiveUnitPack(null));
    afterAll(() => setActiveUnitPack(null));

    it('prefers the active pack, then the starter chapters, then the controlled pack', () => {
        const fromActive = resolveRetentionProbeItem(probe(), { activePack: CUSTOM_PACK, starterPacks: [MOONLIT_OBSERVATORY_PACK] });
        expect(fromActive).toEqual(expect.objectContaining({
            sourceKind: 'active-pack',
            sourcePackId: 'resolver-test-pack',
            sourcePackTitle: 'Resolver Test Pack'
        }));
        expect(packItemIdOf(fromActive)).toBe('test-waters-day-1');

        const fromStarter = resolveRetentionProbeItem(probe(), { activePack: null, starterPacks: [MOONLIT_OBSERVATORY_PACK] });
        expect(fromStarter).toEqual(expect.objectContaining({ sourceKind: 'starter-pack', sourcePackId: MOONLIT_OBSERVATORY_PACK_ID }));
        expect(packItemIdOf(fromStarter)).toBe('observatory-waters-day-1');

        // Waters is not a controlled-pack family: with both pack tiers disabled nothing can carry it.
        expect(resolveRetentionProbeItem(probe(), { activePack: null, starterPacks: [] })).toBeNull();

        const fromControlled = resolveRetentionProbeItem(probe({
            objectiveId: 'vocab_context_meaning',
            itemFamilyId: 'family_vocab_calm_context',
            equivalenceGroup: 'equiv_calm_peaceful',
            originalContextId: CALM_PRACTICE_CONTEXT
        }), { activePack: null, starterPacks: [MOONLIT_OBSERVATORY_PACK, WHISPERING_HARBOR_PACK] });
        expect(fromControlled).toEqual(expect.objectContaining({
            sourceKind: 'controlled-pack',
            sourcePackId: CONTROLLED_CONTENT_PACK_ID
        }));
        expect(fromControlled?.monster).toEqual(expect.objectContaining({
            contextId: CALM_DAY1_CONTEXT,
            itemFamilyId: 'family_vocab_calm_context',
            equivalenceGroup: 'equiv_calm_peaceful',
            assessmentRole: 'delayed-probe',
            probeStage: 'day-1',
            attemptKind: 'review',
            supportLevel: 0,
            reviewerStatus: 'system-reviewed'
        }));

        // A family both a starter chapter and the controlled pack cover is served by the chapter.
        const fromChapter = resolveRetentionProbeItem(probe({
            objectiveId: 'past_tense_basic',
            itemFamilyId: 'family_past_regular_visited',
            equivalenceGroup: 'equiv_past_regular_ed',
            originalContextId: 'family_past_regular_visited_context_1'
        }), { activePack: null, starterPacks: [GOLDEN_UNIT_PACK] });
        expect(fromChapter).toEqual(expect.objectContaining({ sourceKind: 'starter-pack', sourcePackId: GOLDEN_UNIT_PACK_ID }));
        expect(fromChapter?.monster.contextId).toBe('golden_past_visited_context_4');
    });

    it('defaults to the active unit pack and the whole starter library, and treats an explicit null as "no active pack"', () => {
        setActiveUnitPack(CUSTOM_PACK);
        expect(resolveRetentionProbeItem(probe())?.sourceKind).toBe('active-pack');

        setActiveUnitPack(null);
        const fromLibrary = resolveRetentionProbeItem(probe());
        expect(fromLibrary).toEqual(expect.objectContaining({ sourceKind: 'starter-pack', sourcePackId: MOONLIT_OBSERVATORY_PACK_ID }));
        expect(packItemIdOf(fromLibrary)).toBe('observatory-waters-day-1');

        const fromHarbor = resolveRetentionProbeItem(tookProbe(), { activePack: null });
        expect(fromHarbor).toEqual(expect.objectContaining({ sourceKind: 'starter-pack', sourcePackId: WHISPERING_HARBOR_PACK_ID }));
        expect(fromHarbor?.monster.contextId).toBe('harbor_past_took_context_3');
    });

    it('skips a starter chapter that is the active pack (same packId), so an edited copy is never second-guessed by the stock one', () => {
        const trimmed = {
            ...MOONLIT_OBSERVATORY_PACK,
            items: MOONLIT_OBSERVATORY_PACK.items.filter((item) => item.id !== 'observatory-waters-day-1')
        };
        // The stock Chapter 2 carries the waters echo on its own.
        expect(packItemIdOf(resolveRetentionProbeItem(probe(), { activePack: null, starterPacks: [MOONLIT_OBSERVATORY_PACK] }))).toBe('observatory-waters-day-1');
        // An educator's trimmed Chapter 2 (same packId, without that probe) is active: the stock copy is not re-scanned,
        // so the echo waits instead of quietly serving the content the educator removed.
        expect(resolveRetentionProbeItem(probe(), { activePack: trimmed, starterPacks: [MOONLIT_OBSERVATORY_PACK] })).toBeNull();
    });

    it('resolves across chapters when there is no active pack or the active pack is a different chapter', () => {
        // Chapter 2 is active and has no past-tense probes at all; Chapter 3 carries the echo.
        const withOtherChapterActive = resolveRetentionProbeItem(tookProbe(), { activePack: MOONLIT_OBSERVATORY_PACK });
        expect(withOtherChapterActive).toEqual(expect.objectContaining({ sourceKind: 'starter-pack', sourcePackId: WHISPERING_HARBOR_PACK_ID }));
        expect(packItemIdOf(withOtherChapterActive)).toBe('harbor-past-took-day-1');
        expect(resolveRetentionProbeItem(tookProbe(), { activePack: null })).toEqual(withOtherChapterActive);

        // A vocab echo learned in Chapter 3, with no pack active at all: Chapters 1–3 author no vocab probe, so
        // Chapter 4's reviewed `dim` echo carries it as a cross-family stand-in, tagged with the scheduled family.
        const vocab = resolveRetentionProbeItem(probe({
            objectiveId: 'vocab_context_meaning',
            itemFamilyId: 'family_vocab_faded_context',
            equivalenceGroup: 'equiv_faded_hard_to_see',
            originalContextId: 'harbor_vocab_faded_context_1'
        }), { activePack: null });
        expect(vocab).toEqual(expect.objectContaining({ sourceKind: 'starter-pack', sourcePackId: LANTERN_MARKET_PACK_ID }));
        expect(vocab?.monster).toEqual(expect.objectContaining({
            packItemId: 'lantern-vocab-dim-day-1',
            contextId: 'lantern_vocab_dim_context_2',
            itemFamilyId: 'family_vocab_faded_context',
            equivalenceGroup: 'equiv_faded_hard_to_see',
            assessmentRole: 'delayed-probe',
            probeStage: 'day-1',
            supportLevel: 0
        }));
        // Before Chapter 4 the same echo waited: the 13 slots Q02 filled were the whole reason.
        expect(resolveRetentionProbeItem(probe({
            objectiveId: 'vocab_context_meaning',
            itemFamilyId: 'family_vocab_faded_context',
            equivalenceGroup: 'equiv_faded_hard_to_see',
            originalContextId: 'harbor_vocab_faded_context_1'
        }), { activePack: null, starterPacks: [GOLDEN_UNIT_PACK, MOONLIT_OBSERVATORY_PACK, WHISPERING_HARBOR_PACK] })).toBeNull();
    });

    it('is deterministic and returns stable monster ids', () => {
        const first = resolveRetentionProbeItem(tookProbe(), { activePack: null });
        const second = resolveRetentionProbeItem(tookProbe(), { activePack: null });
        expect(second).toEqual(first);
        expect(second?.monster.id).toBe(first?.monster.id);
    });
});

describe('resolveRetentionProbeItem · family preference', () => {
    beforeEach(() => setActiveUnitPack(null));
    afterAll(() => setActiveUnitPack(null));

    it('prefers the same family anywhere in the starter tier before a stand-in from an earlier chapter', () => {
        const fromLibrary = resolveRetentionProbeItem(tookProbe(), { activePack: null, starterPacks: [GOLDEN_UNIT_PACK, WHISPERING_HARBOR_PACK] });
        // Chapter 1 has a reviewed past-tense day-1 probe of another family, but Chapter 3 has the `took` probe itself.
        expect(packItemIdOf(fromLibrary)).toBe('harbor-past-took-day-1');
        expect(fromLibrary?.monster.itemFamilyId).toBe(TOOK);
        expect(fromLibrary?.monster.contextId).toBe('harbor_past_took_context_3');
    });

    it('lets a reviewed same-objective, same-stage probe of another family stand in, tagged with the scheduled family so the answer closes the probe', () => {
        const standIn = resolveRetentionProbeItem(tookProbe(), { activePack: null, starterPacks: [GOLDEN_UNIT_PACK] });
        const authored = GOLDEN_UNIT_PACK.items.find((item) => item.id === 'past-visited-day-1');
        expect(standIn?.sourceKind).toBe('starter-pack');
        expect(standIn?.monster).toEqual(expect.objectContaining({
            packItemId: 'past-visited-day-1',
            contextId: 'golden_past_visited_context_4',
            question: authored?.question,
            hint: authored?.hint,
            correctAnswer: 'visited',
            assessmentRole: 'delayed-probe',
            probeStage: 'day-1',
            supportLevel: 0,
            attemptKind: 'review',
            reviewerStatus: 'system-reviewed',
            // The stand-in's own family gives way to the scheduled family (closure bookkeeping).
            itemFamilyId: TOOK,
            equivalenceGroup: TOOK_EQUIV,
            probeScheduledFor: T0 + DAY_MS
        }));
        expect((standIn?.monster as UnitPackMonster | undefined)?.gremlinId).toBe(authored?.gremlinId);
        expect((standIn?.monster as UnitPackMonster).contentPackId).toBe(GOLDEN_UNIT_PACK_ID);
    });

    it('keeps the active tier first even when only a cross-family probe of the same objective and stage lives there', () => {
        const fromActive = resolveRetentionProbeItem(tookProbe(), { activePack: GOLDEN_UNIT_PACK, starterPacks: [WHISPERING_HARBOR_PACK] });
        expect(fromActive?.sourceKind).toBe('active-pack');
        expect(packItemIdOf(fromActive)).toBe('past-visited-day-1');
        expect(fromActive?.monster.itemFamilyId).toBe(TOOK);
    });

    it('matches a probe through its equivalence group when the family id differs', () => {
        // Observatory's `checks` routine shares Harbor's equivalence group but not its family id.
        const checksProbe = probe({ itemFamilyId: 'family_present_routine_checks', equivalenceGroup: 'equiv_present_routine_checks_s', originalContextId: 'harbor_present_checks_context_1' });
        const resolved = resolveRetentionProbeItem(checksProbe, { activePack: CUSTOM_PACK });
        // CUSTOM_PACK has no present-simple day-1 probe of that family or group, so the active tier's stand-in wins.
        expect(packItemIdOf(resolved)).toBe('test-waters-day-1');
        expect(resolved?.monster).toEqual(expect.objectContaining({ itemFamilyId: 'family_present_routine_checks', equivalenceGroup: 'equiv_present_routine_checks_s' }));

        const withGroupMatch = buildReviewedUnitPack({
            packId: 'resolver-group-pack',
            title: 'Group Pack',
            reviewerStatus: 'system-reviewed',
            createdAt: '2026-07-01T00:00:00.000Z',
            items: [
                syntheticItem({ id: 'group-waters-day-1', familyId: 'family_present_routine_checks_alias', equivalenceGroup: 'equiv_present_routine_checks_s', contextId: 'group_checks_context_5', role: 'delayed-probe', stage: 'day-1' }),
                syntheticItem({ id: 'group-opens-day-1', familyId: OPENS, equivalenceGroup: OPENS_EQUIV, contextId: 'group_opens_context_5', role: 'delayed-probe', stage: 'day-1' }),
                syntheticItem({ id: 'group-waters-practice', familyId: 'family_present_routine_checks_alias', equivalenceGroup: 'equiv_present_routine_checks_s', contextId: 'group_checks_context_1', role: 'practice' })
            ]
        });
        const viaGroup = resolveRetentionProbeItem(checksProbe, { activePack: withGroupMatch, starterPacks: [] });
        expect(packItemIdOf(viaGroup)).toBe('group-waters-day-1');
        expect(viaGroup?.monster).toEqual(expect.objectContaining({
            itemFamilyId: 'family_present_routine_checks',
            equivalenceGroup: 'equiv_present_routine_checks_s',
            contextId: 'group_checks_context_5'
        }));
    });
});

describe('resolveRetentionProbeItem · strict invariants', () => {
    beforeEach(() => setActiveUnitPack(null));
    afterAll(() => setActiveUnitPack(null));

    it('never serves the original learning context, even when it is the family’s only probe', () => {
        // The custom pack's only waters day-1 probe sits in the original context: excluded, and the opens probe stands in.
        const standIn = resolveRetentionProbeItem(probe({ originalContextId: 'test_present_waters_context_9' }), { activePack: CUSTOM_PACK, starterPacks: [] });
        expect(standIn?.monster).toEqual(expect.objectContaining({
            packItemId: 'test-opens-day-1',
            contextId: 'test_present_opens_context_9',
            itemFamilyId: WATERS
        }));
        // Nothing else in that pack, the library is disabled, and the controlled pack lacks the family.
        expect(resolveRetentionProbeItem(probe({ originalContextId: 'test_present_waters_context_9' }), { activePack: ONLY_ORIGINAL_CONTEXT_PACK, starterPacks: [] })).toBeNull();
        // Starter chapters obey the same rule.
        const fromHarbor = resolveRetentionProbeItem(tookProbe({ originalContextId: 'harbor_past_took_context_3' }), { activePack: null, starterPacks: [WHISPERING_HARBOR_PACK] });
        expect(fromHarbor).toBeNull();
    });

    it('refuses a controlled-pack variant that was not authored as a probe of this very stage', () => {
        const calm = (stage: 'day-1' | 'day-7', originalContextId: string) => probe({
            stage,
            probeId: `probe_${stage}_family_vocab_calm_context`,
            objectiveId: 'vocab_context_meaning',
            itemFamilyId: 'family_vocab_calm_context',
            equivalenceGroup: 'equiv_calm_peaceful',
            originalContextId
        });
        // The day-1 variant's own context was the learning context: only the practice and day-7 variants remain,
        // and `getControlledProbeItem` would re-tag one of them. The resolver declines instead of promoting.
        expect(resolveRetentionProbeItem(calm('day-1', CALM_DAY1_CONTEXT), { activePack: null, starterPacks: [] })).toBeNull();
        // The practice context is free for the day-1 variant.
        expect(resolveRetentionProbeItem(calm('day-1', CALM_PRACTICE_CONTEXT), { activePack: null, starterPacks: [] })?.monster.contextId).toBe(CALM_DAY1_CONTEXT);
        // A day-7 echo is carried only by the day-7 variant.
        expect(resolveRetentionProbeItem(calm('day-7', CALM_PRACTICE_CONTEXT), { activePack: null, starterPacks: [] })?.monster.contextId).toBe(CALM_DAY7_CONTEXT);
        expect(resolveRetentionProbeItem(calm('day-7', CALM_DAY7_CONTEXT), { activePack: null, starterPacks: [] })).toBeNull();
    });

    it('ignores unreviewed probes and never promotes practice or transfer items into a probe', () => {
        const unreviewed = withItem(CUSTOM_PACK, 'test-waters-day-1', { reviewerStatus: 'unreviewed' });
        expect(packItemIdOf(resolveRetentionProbeItem(probe(), { activePack: unreviewed, starterPacks: [] }))).toBe('test-opens-day-1');

        const allUnreviewed = {
            ...unreviewed,
            items: unreviewed.items.map((item) => (item.assessmentRole === 'delayed-probe' ? { ...item, reviewerStatus: 'rejected' as const } : item))
        };
        // A practice item and a transfer item of the very family exist, yet nothing is served.
        expect(resolveRetentionProbeItem(probe(), { activePack: allUnreviewed, starterPacks: [] })).toBeNull();
        expect(resolveRetentionProbeItem(probe(), { activePack: NO_PROBE_PACK, starterPacks: [] })).toBeNull();

        // Never a transfer item, never a practice item, even when asked for the same objective and stage.
        const transferAsProbe = withItem(withItem(NO_PROBE_PACK, 'noprobe-waters-transfer', { assessmentRole: 'practice' as const }), 'noprobe-waters-practice', { assessmentRole: 'practice' as const });
        expect(resolveRetentionProbeItem(probe(), { activePack: transferAsProbe, starterPacks: [] })).toBeNull();
    });

    it('serves only the exact stage and objective', () => {
        // A day-7 echo is never carried by the day-1 probe of the same family.
        expect(resolveRetentionProbeItem(probe({ stage: 'day-7', originalContextId: 'test_present_waters_context_8' }), { activePack: CUSTOM_PACK, starterPacks: [] })).toBeNull();
        expect(packItemIdOf(resolveRetentionProbeItem(probe({ stage: 'day-7' }), { activePack: CUSTOM_PACK, starterPacks: [] }))).toBe('test-waters-day-7');
        // Another objective's probes are invisible.
        expect(resolveRetentionProbeItem(probe({ objectiveId: 'past_tense_basic' }), { activePack: CUSTOM_PACK, starterPacks: [] })).toBeNull();
        // Malformed probes resolve to nothing instead of throwing.
        expect(resolveRetentionProbeItem(probe({ stage: 'day-3' as DueRetentionProbe['stage'] }), { activePack: null, starterPacks: [] })).toBeNull();
        expect(resolveRetentionProbeItem(probe({ objectiveId: 'not_an_objective' as LearningObjectiveId }), { activePack: CUSTOM_PACK, starterPacks: [] })).toBeNull();
        expect(resolveRetentionProbeItem(null as unknown as DueRetentionProbe)).toBeNull();
    });

    it('always enforces zero support, the probe role, and the probe stage on the returned monster', () => {
        const sloppy = withItem(CUSTOM_PACK, 'test-waters-day-1', { supportLevel: 3, attemptKind: 'practice' as const });
        const resolved = resolveRetentionProbeItem(probe(), { activePack: sloppy, starterPacks: [] })?.monster;
        expect(resolved).toEqual(expect.objectContaining({ supportLevel: 0, assessmentRole: 'delayed-probe', probeStage: 'day-1', attemptKind: 'review', reviewerStatus: 'system-reviewed' }));
        // The authentic question, key, hint, coaching, and provenance survive untouched.
        expect(resolved).toEqual(expect.objectContaining({
            question: 'Every morning, Sam ___ (water) the seedlings. Choose the correct verb form.',
            options: ['waters', 'water', 'watered', 'watering'],
            correctAnswer: 'waters',
            correct_index: 0,
            explanation: 'One person in a daily routine, so the verb needs an -s.',
            hint: 'Check who or what does the action.',
            packItemId: 'test-waters-day-1',
            contentPackId: 'resolver-test-pack',
            interactionPayload: undefined,
            distractorFeedback: undefined
        }));
    });
});

describe('answering a resolved probe closes the due probe and earns retention evidence', () => {
    beforeEach(() => setActiveUnitPack(null));
    afterAll(() => setActiveUnitPack(null));

    it('same-family probe: the real store evidence path yields delayed-independent evidence, clears day-1, keeps day-7, and turns the seal gold', () => {
        const baseline = baselineEvent();
        const due = buildDueRetentionProbes([baseline], EIGHT_DAYS_LATER);
        expect(due.map((entry) => entry.stage)).toEqual(['day-1', 'day-7']);

        const resolved = must(resolveRetentionProbeItem(due[0], { activePack: null, starterPacks: [MOONLIT_OBSERVATORY_PACK] }), 'same-family resolution');
        const event = answerEvent(resolved.monster, EIGHT_DAYS_LATER);
        expect(event).toEqual(expect.objectContaining({
            eventType: 'answer',
            result: 'correct',
            assessmentRole: 'delayed-probe',
            probeStage: 'day-1',
            evidenceStrength: 'delayed-independent',
            hintUsed: false,
            supportLevel: 0,
            itemFamilyId: WATERS,
            equivalenceGroup: WATERS_EQUIV,
            contextId: 'observatory_present_waters_context_3',
            learningObjectiveId: 'present_simple',
            reviewerStatus: 'system-reviewed'
        }));

        expect(buildDueRetentionProbes([baseline, event], EIGHT_DAYS_LATER).map((entry) => entry.stage)).toEqual(['day-7']);
        expect(sealTierForObjective('present_simple', [baseline])).toBe('bronze');
        expect(sealTierForObjective('present_simple', [baseline, event])).toBe('gold');
    });

    it('cross-family stand-in: the answer still closes the scheduled family’s probe and earns gold for the objective', () => {
        const baseline = harborTookBaseline();
        const [day1] = buildDueRetentionProbes([baseline], EIGHT_DAYS_LATER);
        expect(day1.itemFamilyId).toBe(TOOK);

        const standIn = must(resolveRetentionProbeItem(day1, { activePack: null, starterPacks: [GOLDEN_UNIT_PACK] }), 'stand-in resolution');
        expect(packItemIdOf(standIn)).toBe('past-visited-day-1');
        const event = answerEvent(standIn.monster, EIGHT_DAYS_LATER);

        // Without the family linkage the day-1 echo for `took` would stay due forever.
        expect(event).toEqual(expect.objectContaining({ itemFamilyId: TOOK, contextId: 'golden_past_visited_context_4', evidenceStrength: 'delayed-independent' }));
        expect(buildDueRetentionProbes([baseline, event], EIGHT_DAYS_LATER).map((entry) => entry.stage)).toEqual(['day-7']);
        expect(sealTierForObjective('past_tense_basic', [baseline, event])).toBe('gold');
        // A probe answer is measurement, never a new baseline: on its own it schedules nothing.
        expect(buildDueRetentionProbes([event], EIGHT_DAYS_LATER)).toEqual([]);
        // The stand-in's own family was never actually answered, so no phantom breadth is credited.
        expect(distinctIndependentItemCount([baseline, event])).toBe(1);
        expect(sealTierForObjective('past_tense_basic', [event])).toBe('gold');
        expect(sealTierForObjective('past_tense_basic', [baseline])).toBe('bronze');
    });

    it('a hinted or wrong answer never earns retention evidence or turns the seal gold', () => {
        const baseline = baselineEvent();
        const [day1] = buildDueRetentionProbes([baseline], EIGHT_DAYS_LATER);
        const resolved = must(resolveRetentionProbeItem(day1, { activePack: null, starterPacks: [MOONLIT_OBSERVATORY_PACK] }), 'resolution');

        // Scheduling and evidence are separate ledgers: a supported correct answer retires the echo in the
        // scheduler (it was answered), but it is not independent retention evidence, so the seal stays bronze.
        const hinted = answerEvent(resolved.monster, EIGHT_DAYS_LATER, { hintUsed: true });
        expect(hinted.evidenceStrength).toBe('supported');
        expect(buildDueRetentionProbes([baseline, hinted], EIGHT_DAYS_LATER).map((entry) => entry.stage)).toEqual(['day-7']);
        expect(sealTierForObjective('present_simple', [baseline, hinted])).toBe('bronze');

        // A miss keeps the echo due (after the one-day retry cooldown) and records the failed attempt; its overdue
        // time is now zero, so the untouched 7-day echo is offered first.
        const wrong = answerEvent(resolved.monster, EIGHT_DAYS_LATER, {
            result: 'wrong',
            selectedOption: resolved.monster.options.find((option) => option !== resolved.monster.correctAnswer)
        });
        expect(wrong.result).toBe('wrong');
        const afterMiss = buildDueRetentionProbes([baseline, wrong], EIGHT_DAYS_LATER + DAY_MS);
        expect(afterMiss.map((entry) => entry.stage)).toEqual(['day-7', 'day-1']);
        expect(afterMiss.find((entry) => entry.stage === 'day-1')).toEqual(expect.objectContaining({ priorFailedAttempts: 1, overdueMs: 0 }));
        expect(sealTierForObjective('present_simple', [baseline, wrong])).toBe('bronze');
    });

    it('Q02: every one of the seven objectives can earn a Gold Seal from the starter library alone, with no pack active and no API key', () => {
        // One reviewed practice context per objective, taken from across the six chapters.
        const starts: ReadonlyArray<[LearningObjectiveId, string, string, string]> = [
            ['present_simple', WATERS, WATERS_EQUIV, 'observatory_present_waters_context_1'],
            ['past_tense_basic', TOOK, TOOK_EQUIV, 'harbor_past_took_context_1'],
            ['vocab_context_meaning', 'family_vocab_dim_context', 'equiv_dim_not_very_bright', 'lantern_vocab_dim_context_1'],
            ['pronoun_reference', 'family_pronoun_subject_she', 'equiv_she_named_person', 'lantern_pronoun_she_context_1'],
            ['preposition_place_time', 'family_preposition_place_between', 'equiv_between_place', 'lantern_prep_between_context_1'],
            ['reading_detail', 'family_reading_detail_object', 'equiv_find_stated_thing', 'lantern_detail_bell_context_1'],
            ['reading_inference', 'family_inference_saving_coins', 'equiv_saving_coins_small_choice', 'lantern_infer_coins_context_1']
        ];
        expect(starts.map(([objectiveId]) => objectiveId)).toEqual(LEARNING_OBJECTIVES.map((objective) => objective.objectiveId));

        starts.forEach(([objectiveId, itemFamilyId, equivalenceGroup, contextId]) => {
            const baseline = baselineEvent({ learningObjectiveId: objectiveId, itemFamilyId, equivalenceGroup, contextId });
            const due = buildDueRetentionProbes([baseline], EIGHT_DAYS_LATER);
            expect(due.map((entry) => entry.stage)).toEqual(['day-1', 'day-7']);

            const events = [baseline];
            due.forEach((entry) => {
                const resolved = must(resolveRetentionProbeItem(entry, { activePack: null }), `${objectiveId} ${entry.stage} echo`);
                expect(resolved.sourceKind).toBe('starter-pack');
                expect(resolved.monster).toEqual(expect.objectContaining({
                    learningObjectiveId: objectiveId,
                    assessmentRole: 'delayed-probe',
                    probeStage: entry.stage,
                    supportLevel: 0,
                    reviewerStatus: 'system-reviewed'
                }));
                // The learning sentence is never the probe, and the two echoes are two different pages.
                expect(resolved.monster.contextId).not.toBe(contextId);
                events.push(answerEvent(resolved.monster, EIGHT_DAYS_LATER));
            });
            expect(new Set(events.slice(1).map((event) => event.contextId)).size).toBe(2);
            expect(events.slice(1).every((event) => event.evidenceStrength === 'delayed-independent')).toBe(true);
            // Both echoes closed and the objective's seal is gold: the whole loop ran on built-in content.
            expect(buildDueRetentionProbes(events, EIGHT_DAYS_LATER)).toEqual([]);
            expect(sealTierForObjective(objectiveId, events)).toBe('gold');
        });
    });
});

// --- Memory Echo launch -----------------------------------------------------------

describe('buildMemoryEchoLaunch', () => {
    beforeEach(() => setActiveUnitPack(null));
    afterAll(() => setActiveUnitPack(null));

    const twoFamilies = (): LearningEvent[] => [baselineEvent(), harborTookBaseline()];

    it('is empty when nothing is due', () => {
        const launch = buildMemoryEchoLaunch([baselineEvent()], { now: T0 + 12 * 60 * 60 * 1000, activePack: null });
        expect(launch).toEqual({
            dueCount: 0,
            resolved: [],
            monsters: [],
            objectiveIds: [],
            stages: [],
            context: 'Memory Echo: no retention checks are due right now.',
            source: 'srs'
        });
        expect(buildMemoryEchoLaunch([], { now: EIGHT_DAYS_LATER, activePack: null }).dueCount).toBe(0);
    });

    it('resolves every due probe it can carry, most overdue first, at zero support, and reports the rest', () => {
        const launch = buildMemoryEchoLaunch(twoFamilies(), {
            now: EIGHT_DAYS_LATER,
            activePack: null,
            starterPacks: [MOONLIT_OBSERVATORY_PACK, WHISPERING_HARBOR_PACK]
        });
        expect(launch.dueCount).toBe(4);
        expect(launch.monsters.map((monster) => (monster as UnitPackMonster).packItemId)).toEqual(['observatory-waters-day-1', 'harbor-past-took-day-1']);
        expect(launch.resolved.map((item) => item.sourceKind)).toEqual(['starter-pack', 'starter-pack']);
        expect(launch.objectiveIds).toEqual(['present_simple', 'past_tense_basic']);
        expect(launch.stages).toEqual(['day-1']);
        expect(launch.source).toBe('srs');
        launch.monsters.forEach((monster) => {
            expect(monster).toEqual(expect.objectContaining({
                assessmentRole: 'delayed-probe',
                probeStage: 'day-1',
                supportLevel: 0,
                attemptKind: 'review',
                reviewerStatus: 'system-reviewed'
            }));
            expect(monster.contextId).not.toBe('observatory_present_waters_context_1');
            expect(monster.contextId).not.toBe('harbor_past_took_context_1');
        });
        expect(launch.context).toContain('2 retention checks ready (2 more due, waiting for reviewed probe content)');
        expect(launch.context).toContain('Skills: Present Simple, Basic Past Tense');
        expect(launch.context).toContain('Stages: 24-hour ×2');
        expect(launch.context).toContain(`Sources: ${MOONLIT_OBSERVATORY_PACK.title} (1) + ${WHISPERING_HARBOR_PACK.title} (1)`);
        expect(JSON.stringify(launch)).not.toMatch(/studentName|guardianEmail|schoolName/);
    });

    it('says so when probes are due but no reviewed content can carry them', () => {
        const launch = buildMemoryEchoLaunch(twoFamilies(), { now: EIGHT_DAYS_LATER, activePack: null, starterPacks: [] });
        expect(launch.dueCount).toBe(4);
        expect(launch.monsters).toEqual([]);
        expect(launch.context).toBe('Memory Echo: 4 retention checks due, waiting for reviewed probe content.');
    });

    it('deduplicates by monster id and context when two families fall back to the same probe', () => {
        const events = [
            baselineEvent({ itemFamilyId: OPENS, equivalenceGroup: OPENS_EQUIV, contextId: 'observatory_present_opens_context_1' }),
            baselineEvent({ itemFamilyId: 'family_present_routine_checks', equivalenceGroup: 'equiv_present_routine_checks_s', contextId: 'observatory_present_checks_context_1' })
        ];
        const launch = buildMemoryEchoLaunch(events, { now: EIGHT_DAYS_LATER, activePack: null, starterPacks: [MOONLIT_OBSERVATORY_PACK] });
        // Both day-1 echoes can only be carried by Chapter 2's single present-simple probe; neither day-7 echo has content.
        expect(launch.dueCount).toBe(4);
        expect(launch.monsters).toHaveLength(1);
        expect((launch.monsters[0] as UnitPackMonster).packItemId).toBe('observatory-waters-day-1');
        expect(launch.resolved[0].probe.itemFamilyId).toBe(OPENS);
        expect(launch.monsters[0].itemFamilyId).toBe(OPENS);
    });

    it('honours the limit (default 5) and treats limit 0 as nothing to launch', () => {
        const limited = buildMemoryEchoLaunch(twoFamilies(), { now: EIGHT_DAYS_LATER, activePack: null, starterPacks: [MOONLIT_OBSERVATORY_PACK, WHISPERING_HARBOR_PACK], limit: 1 });
        expect(limited.dueCount).toBe(4);
        expect(limited.monsters).toHaveLength(1);
        expect(limited.context).toContain('1 retention check ready (3 more due');

        expect(buildMemoryEchoLaunch(twoFamilies(), { now: EIGHT_DAYS_LATER, activePack: null, starterPacks: [MOONLIT_OBSERVATORY_PACK, WHISPERING_HARBOR_PACK], limit: 0 }).monsters).toEqual([]);

        // Six families are due; the default launch offers five.
        const six = [
            baselineEvent(),
            baselineEvent({ itemFamilyId: OPENS, equivalenceGroup: OPENS_EQUIV, contextId: 'observatory_present_opens_context_1' }),
            baselineEvent({ itemFamilyId: 'family_present_routine_checks', equivalenceGroup: 'equiv_present_routine_checks_s', contextId: 'observatory_present_checks_context_1' }),
            harborTookBaseline(),
            baselineEvent({ itemFamilyId: 'family_past_regular_visited', equivalenceGroup: 'equiv_past_regular_ed', contextId: 'golden_past_visited_context_1', learningObjectiveId: 'past_tense_basic' }),
            baselineEvent({ itemFamilyId: 'family_pronoun_subject_she', equivalenceGroup: 'equiv_she_named_person', contextId: 'harbor_pronoun_she_context_1', learningObjectiveId: 'pronoun_reference' })
        ];
        const launch = buildMemoryEchoLaunch(six, { now: EIGHT_DAYS_LATER, activePack: null });
        expect(DEFAULT_MEMORY_ECHO_LIMIT).toBe(5);
        expect(launch.dueCount).toBe(12);
        expect(launch.monsters).toHaveLength(5);
        expect(new Set(launch.monsters.map((monster) => monster.id)).size).toBe(5);
        expect(new Set(launch.monsters.map((monster) => monster.contextId)).size).toBe(5);
    });

    it('draws from the active unit pack by default and never carries learner identity', () => {
        setActiveUnitPack(CUSTOM_PACK);
        const launch = buildMemoryEchoLaunch([baselineEvent()], { now: EIGHT_DAYS_LATER, starterPacks: [] });
        expect(launch.monsters.map((monster) => (monster as UnitPackMonster).packItemId)).toEqual(['test-waters-day-1', 'test-waters-day-7']);
        expect(launch.resolved.every((item) => item.sourceKind === 'active-pack')).toBe(true);
        expect(launch.stages).toEqual(['day-1', 'day-7']);
        expect(launch.context).toContain(`Sources: ${CUSTOM_PACK.title} (2)`);
        expect(JSON.stringify(launch)).not.toMatch(/studentName|guardianEmail|schoolName|childName/);
    });
});

// --- Offline measurement coverage audit ---------------------------------------------

describe('summarizeOfflineMeasurementCoverage', () => {
    it('reports all 7 canonical objectives in catalog order with reviewed practice, day-1, day-7 and transfer counts for the six-chapter starter library on two tracks', () => {
        const coverage = summarizeOfflineMeasurementCoverage();
        expect(coverage.objectives.map((entry) => entry.objectiveId)).toEqual(LEARNING_OBJECTIVES.map((objective) => objective.objectiveId));
        expect(coverage.packCount).toBe(6);
        expect(coverage.itemCount).toBe(124);
        expect(coverage.itemCount).toBe(STARTER_UNIT_PACK_ITEM_COUNT);
        expect(coverage.totals).toEqual({ practice: 85, 'day-1': 13, 'day-7': 11, transfer: 15 });
        expect(coverage.packs.map((pack) => pack.packId)).toEqual([
            GOLDEN_UNIT_PACK_ID, MOONLIT_OBSERVATORY_PACK_ID, WHISPERING_HARBOR_PACK_ID, LANTERN_MARKET_PACK_ID, CLOUDBRIDGE_WEATHER_PACK_ID, FORGOTTEN_LETTERS_PACK_ID
        ]);

        const countsByObjective = Object.fromEntries(coverage.objectives.map((entry) => [entry.objectiveId, entry.counts]));
        expect(countsByObjective).toEqual({
            present_simple: { practice: 16, 'day-1': 2, 'day-7': 2, transfer: 1 },
            past_tense_basic: { practice: 28, 'day-1': 4, 'day-7': 1, transfer: 2 },
            vocab_context_meaning: { practice: 6, 'day-1': 1, 'day-7': 3, transfer: 1 },
            pronoun_reference: { practice: 8, 'day-1': 2, 'day-7': 1, transfer: 1 },
            preposition_place_time: { practice: 15, 'day-1': 1, 'day-7': 1, transfer: 3 },
            reading_detail: { practice: 6, 'day-1': 2, 'day-7': 2, transfer: 2 },
            reading_inference: { practice: 6, 'day-1': 1, 'day-7': 1, transfer: 5 }
        });
        expect(coverage.objectives.find((entry) => entry.objectiveId === 'past_tense_basic')).toEqual(expect.objectContaining({
            title: 'Basic Past Tense',
            counts: { practice: 28, 'day-1': 4, 'day-7': 1, transfer: 2 },
            families: { practice: 18, 'day-1': 4, 'day-7': 1, transfer: 2 },
            missingSlots: []
        }));
        expect(coverage.objectives.find((entry) => entry.objectiveId === 'preposition_place_time')?.families).toEqual({ practice: 8, 'day-1': 1, 'day-7': 1, transfer: 3 });

        // Q02 (Chapter 4) filled the 13 slots the first three chapters lacked: the 7 × 4 offline Gold-Seal matrix is complete.
        expect(coverage.missingSlots).toEqual([]);
        expect(coverage.complete).toBe(true);
        expect(coverage.objectives.every((entry) => entry.missingSlots.length === 0)).toBe(true);
        // Every objective can be learned, echoed at 24 hours, echoed at 7 days, and transferred without an API key.
        coverage.objectives.forEach((entry) => {
            expect(Object.values(entry.counts).every((count) => count >= 1)).toBe(true);
            expect(Object.values(entry.families).every((count) => count >= 1)).toBe(true);
        });
        // Chapter 4 alone carries the slots nobody else had: every one of its 13 measurement items lands in a slot that is empty without it.
        const withoutChapter4 = summarizeOfflineMeasurementCoverage([GOLDEN_UNIT_PACK, MOONLIT_OBSERVATORY_PACK, WHISPERING_HARBOR_PACK]);
        const chapter4 = coverage.packs.find((pack) => pack.packId === LANTERN_MARKET_PACK_ID)!;
        expect(chapter4.itemCount).toBe(25);
        const filled = LEARNING_OBJECTIVES.flatMap((objective) => (['practice', 'day-1', 'day-7', 'transfer'] as const)
            .filter((slot) => withoutChapter4.objectives.find((entry) => entry.objectiveId === objective.objectiveId)!.counts[slot] === 0)
            .map((slot) => ({ objectiveId: objective.objectiveId, slot })));
        expect(filled).toHaveLength(13);
        const chapter4Measurement = LEARNING_OBJECTIVES.reduce((sum, objective) => {
            const counts = chapter4.objectives[objective.objectiveId];
            return sum + counts['day-1'] + counts['day-7'] + counts.transfer;
        }, 0);
        expect(chapter4Measurement).toBe(13);
        expect(new Set(filled.map((slot) => `${slot.objectiveId}:${slot.slot}`)).size).toBe(13);

        // The Bridge Track (V4 / R05) widens the matrix with a second family per slot it touches, and only deepens it: the
        // Foundations chapters alone are still 28 / 28 at the pre-R05 counts, and the two Bridge chapters alone are not complete.
        const foundations = summarizeOfflineMeasurementCoverage([GOLDEN_UNIT_PACK, MOONLIT_OBSERVATORY_PACK, WHISPERING_HARBOR_PACK, LANTERN_MARKET_PACK]);
        expect(foundations).toEqual(expect.objectContaining({ packCount: 4, itemCount: 84, complete: true, totals: { practice: 57, 'day-1': 9, 'day-7': 7, transfer: 11 } }));
        expect(foundations.objectives.find((entry) => entry.objectiveId === 'past_tense_basic')?.counts).toEqual({ practice: 18, 'day-1': 2, 'day-7': 1, transfer: 2 });
        const bridge = summarizeOfflineMeasurementCoverage([CLOUDBRIDGE_WEATHER_PACK, FORGOTTEN_LETTERS_PACK]);
        expect(bridge).toEqual(expect.objectContaining({ packCount: 2, itemCount: 40, complete: false, totals: { practice: 28, 'day-1': 4, 'day-7': 4, transfer: 4 } }));
        expect(bridge.objectives.find((entry) => entry.objectiveId === 'present_simple')?.counts).toEqual({ practice: 5, 'day-1': 0, 'day-7': 1, transfer: 0 });
        expect(bridge.objectives.find((entry) => entry.objectiveId === 'pronoun_reference')?.counts).toEqual({ practice: 3, 'day-1': 1, 'day-7': 0, transfer: 0 });
        // Every slot a Bridge measurement item lands in was already filled by a Foundations chapter: depth, never a new slot.
        const bridgeSlots = [CLOUDBRIDGE_WEATHER_PACK, FORGOTTEN_LETTERS_PACK].flatMap((pack) => pack.items.filter((item) => item.assessmentRole !== 'practice'))
            .map((item) => `${item.learningObjectiveId}:${measurementSlotForItem(item)}`);
        expect(bridgeSlots).toHaveLength(12);
        bridgeSlots.forEach((key) => {
            const [objectiveId, slot] = key.split(':') as [string, 'day-1' | 'day-7' | 'transfer'];
            expect(foundations.objectives.find((entry) => entry.objectiveId === objectiveId)!.counts[slot]).toBeGreaterThanOrEqual(1);
        });
    });

    it('still reports the 13 missing slots for the first three chapters alone, so the audit keeps its teeth', () => {
        const coverage = summarizeOfflineMeasurementCoverage([GOLDEN_UNIT_PACK, MOONLIT_OBSERVATORY_PACK, WHISPERING_HARBOR_PACK]);
        expect(coverage.packCount).toBe(3);
        expect(coverage.itemCount).toBe(59);
        expect(coverage.totals).toEqual({ practice: 45, 'day-1': 4, 'day-7': 3, transfer: 7 });
        expect(coverage.objectives.every((entry) => entry.missingSlots.length === coverage.missingSlots.filter((slot) => slot.objectiveId === entry.objectiveId).length)).toBe(true);
        expect(coverage.missingSlots).toEqual([
            { objectiveId: 'present_simple', slot: 'day-7' },
            { objectiveId: 'present_simple', slot: 'transfer' },
            { objectiveId: 'vocab_context_meaning', slot: 'day-1' },
            { objectiveId: 'vocab_context_meaning', slot: 'day-7' },
            { objectiveId: 'vocab_context_meaning', slot: 'transfer' },
            { objectiveId: 'pronoun_reference', slot: 'day-1' },
            { objectiveId: 'pronoun_reference', slot: 'transfer' },
            { objectiveId: 'preposition_place_time', slot: 'day-1' },
            { objectiveId: 'preposition_place_time', slot: 'transfer' },
            { objectiveId: 'reading_detail', slot: 'day-1' },
            { objectiveId: 'reading_detail', slot: 'day-7' },
            { objectiveId: 'reading_inference', slot: 'day-1' },
            { objectiveId: 'reading_inference', slot: 'day-7' }
        ]);
        expect(coverage.complete).toBe(false);
        // Chapter 4 on its own is not complete either: it carries only the slots the first three chapters lacked
        // (plus the day-7 / transfer partners its own probes needed), so the complete matrix is a property of the
        // four-chapter Foundations library, not of any one chapter.
        const chapter4Only = summarizeOfflineMeasurementCoverage([LANTERN_MARKET_PACK]);
        expect(chapter4Only.complete).toBe(false);
        expect(chapter4Only.missingSlots).toEqual([
            { objectiveId: 'present_simple', slot: 'day-1' },
            { objectiveId: 'past_tense_basic', slot: 'day-1' },
            { objectiveId: 'past_tense_basic', slot: 'day-7' },
            { objectiveId: 'past_tense_basic', slot: 'transfer' },
            { objectiveId: 'pronoun_reference', slot: 'day-7' },
            { objectiveId: 'preposition_place_time', slot: 'day-7' },
            { objectiveId: 'reading_detail', slot: 'transfer' },
            { objectiveId: 'reading_inference', slot: 'transfer' }
        ]);
    });

    it('audits any pack list: dedupes packs and items, counts only reviewed items, ignores unknown objectives, handles no packs', () => {
        const empty = summarizeOfflineMeasurementCoverage([]);
        expect(empty).toEqual(expect.objectContaining({ packCount: 0, itemCount: 0, complete: false, totals: { practice: 0, 'day-1': 0, 'day-7': 0, transfer: 0 } }));
        expect(empty.missingSlots).toHaveLength(LEARNING_OBJECTIVES.length * 4);

        const doubled = summarizeOfflineMeasurementCoverage([GOLDEN_UNIT_PACK, GOLDEN_UNIT_PACK]);
        expect(doubled.packCount).toBe(1);
        expect(doubled.itemCount).toBe(GOLDEN_UNIT_PACK.items.length);
        expect(doubled.totals).toEqual({ practice: 17, 'day-1': 2, 'day-7': 1, transfer: 3 });

        // Two objects that share a packId are one pack (first occurrence wins), as in the resolver.
        const unreviewedPractice = withItem(CUSTOM_PACK, 'test-waters-practice', { reviewerStatus: 'unreviewed' });
        expect(summarizeOfflineMeasurementCoverage([unreviewedPractice, { ...CUSTOM_PACK, title: 'Later duplicate' }])).toEqual(
            expect.objectContaining({ packCount: 1, packs: [expect.objectContaining({ title: 'Resolver Test Pack' })] })
        );

        const unreviewedProbe = withItem(CUSTOM_PACK, 'test-opens-day-1', { reviewerStatus: 'unreviewed' });
        const audited = summarizeOfflineMeasurementCoverage([
            unreviewedPractice,
            { ...unreviewedProbe, packId: 'resolver-unreviewed-probe-pack' }
        ]);
        expect(audited.packCount).toBe(2);
        expect(audited.objectives.find((entry) => entry.objectiveId === 'present_simple')?.counts).toEqual({ practice: 1, 'day-1': 3, 'day-7': 2, transfer: 2 });
        expect(audited.objectives.find((entry) => entry.objectiveId === 'present_simple')?.families).toEqual({ practice: 1, 'day-1': 2, 'day-7': 1, transfer: 1 });
        expect(audited.objectives.find((entry) => entry.objectiveId === 'past_tense_basic')?.counts).toEqual({ practice: 0, 'day-1': 0, 'day-7': 0, transfer: 0 });

        const duplicatedItems = { ...CUSTOM_PACK, items: [...CUSTOM_PACK.items, ...CUSTOM_PACK.items] };
        expect(summarizeOfflineMeasurementCoverage([duplicatedItems]).itemCount).toBe(CUSTOM_PACK.items.length);

        const unknownObjective = { ...CUSTOM_PACK, items: CUSTOM_PACK.items.map((item) => ({ ...item, learningObjectiveId: 'not_an_objective' })) };
        expect(summarizeOfflineMeasurementCoverage([unknownObjective as ReviewedUnitPack]).itemCount).toBe(0);
    });

    it('is complete only when every objective has at least one reviewed item in every slot', () => {
        const items = LEARNING_OBJECTIVES.flatMap((objective) => (['practice', 'day-1', 'day-7', 'transfer'] as const).map((slot) => ({
            id: `${objective.objectiveId.replace(/_/g, '-')}-${slot}`,
            type: 'reading',
            question: `Read: "Synthetic sentence for ${objective.objectiveId}." What is stated?`,
            options: ['A detail', 'Another detail', 'A third detail', 'A fourth detail'],
            correctAnswer: 'A detail',
            explanation: 'The sentence directly states a detail.',
            hint: 'Find the stated sentence.',
            skillTag: `${objective.objectiveId}:synthetic`,
            difficulty: 'medium',
            questionMode: 'choice',
            learningObjectiveId: objective.objectiveId,
            assessmentRole: slot === 'day-1' || slot === 'day-7' ? 'delayed-probe' : slot,
            probeStage: slot === 'day-1' || slot === 'day-7' ? slot : undefined,
            transferDistance: slot === 'transfer' ? 'near' : 'same-context',
            reviewerStatus: 'system-reviewed',
            supportLevel: 0,
            sourceContextSpan: `Synthetic sentence for ${objective.objectiveId}.`,
            itemFamilyId: `family_${objective.objectiveId}`,
            contextId: `${objective.objectiveId}_${slot}_context`
        })));
        const complete = buildReviewedUnitPack({ packId: 'resolver-complete-pack', title: 'Complete Pack', reviewerStatus: 'system-reviewed', createdAt: '2026-07-01T00:00:00.000Z', items });
        const coverage = summarizeOfflineMeasurementCoverage([complete]);
        expect(coverage.complete).toBe(true);
        expect(coverage.missingSlots).toEqual([]);
        expect(coverage.itemCount).toBe(28);
        expect(coverage.objectives.every((entry) => entry.missingSlots.length === 0 && Object.values(entry.counts).every((count) => count === 1))).toBe(true);
        expect(coverage.packs[0].objectives.reading_inference).toEqual({ practice: 1, 'day-1': 1, 'day-7': 1, transfer: 1 });
    });

    it('classifies items into slots only when reviewed and staged', () => {
        expect(measurementSlotForItem({ assessmentRole: 'practice', reviewerStatus: 'educator-approved' })).toBe('practice');
        expect(measurementSlotForItem({ assessmentRole: 'practice', reviewerStatus: 'educator-edited' })).toBe('practice');
        expect(measurementSlotForItem({ assessmentRole: 'practice', reviewerStatus: 'unreviewed' })).toBeUndefined();
        expect(measurementSlotForItem({ assessmentRole: 'delayed-probe', probeStage: 'day-7', reviewerStatus: 'system-reviewed' })).toBe('day-7');
        expect(measurementSlotForItem({ assessmentRole: 'delayed-probe', reviewerStatus: 'system-reviewed' })).toBeUndefined();
        expect(measurementSlotForItem({ assessmentRole: 'transfer', reviewerStatus: 'system-reviewed' })).toBe('transfer');
        expect(measurementSlotForItem({ assessmentRole: 'instruction', reviewerStatus: 'system-reviewed' })).toBeUndefined();
        expect(measurementSlotForItem({ assessmentRole: 'immediate-repair', reviewerStatus: 'system-reviewed' })).toBeUndefined();
    });
});
