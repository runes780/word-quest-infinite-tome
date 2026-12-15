import type { LearningEvent } from '@/db/db';
import type { Monster } from '@/store/gameStore';
import { buildLearningEvidenceMetadata, type RetentionProbeStage } from './learningEvidenceContract';
import { LEARNING_OBJECTIVES, isKnownObjectiveId, objectiveTitle, type LearningObjectiveId } from './learningObjectives';
import { getActiveUnitPack } from './learningRunAdapter';
import { buildDueRetentionProbes, type DueRetentionProbe } from './retentionProbes';
import { STARTER_UNIT_PACKS } from './starterUnitPacks';
import { unitPackToMonsters, type ReviewedUnitPack, type UnitPackItem, type UnitPackMonster } from './unitPack';
import { CONTROLLED_CONTENT_ITEMS, CONTROLLED_CONTENT_PACK_ID, getControlledProbeItem } from './controlledContentPack';

/**
 * Cross-Pack Memory Echo Resolver · Pedagogy V3 / Q01.
 *
 * `buildDueRetentionProbes()` knows *that* a 24-hour (`day-1`) or 7-day (`day-7`) Memory Echo is
 * due for a content family, but not *which reviewed question* should carry it. Before this module
 * only the single active unit pack was consulted, so a learner who finished Chapter 1 and moved to
 * Chapter 2 (or imported no pack at all) silently lost every due echo that lived in another chapter.
 *
 * This resolver turns each `DueRetentionProbe` into one ready-to-launch, reviewed, zero-support
 * `delayed-probe` monster by scanning, in order:
 *
 *   1. the active unit pack (imported `.wqpack.json`), when there is one;
 *   2. every built-in starter chapter (`STARTER_UNIT_PACKS`), skipping a chapter that *is* the
 *      active pack (same `packId`, so an educator's edited copy is never second-guessed by the
 *      stock one);
 *   3. the reviewed controlled content pack (`getControlledProbeItem`).
 *
 * Within each tier (the active pack; the starter library as a whole, in chapter order) an item of
 * the *same* content family (or equivalence group) is preferred anywhere in the tier; only if none
 * exists with a distinct context may another reviewed `delayed-probe` of the same objective and
 * the same stage stand in (see `asProbeMonster` for the bookkeeping that keeps such an answer
 * closing the scheduled probe).
 *
 * Pedagogical invariants (non-negotiable, enforced on every tier and defended again on the
 * controlled pack): only `assessmentRole === 'delayed-probe'` items of exactly `probe.stage` and
 * `probe.objectiveId` are served; practice and transfer items are never promoted; the item must be
 * `system-reviewed`, `educator-approved`, or `educator-edited`; the original learning context is
 * never re-served; support is always level 0.
 *
 * Everything here is pure and deterministic: no IndexedDB, storage, or window writes, no clock
 * reads except the explicit `now` / `Date.now()` default of `buildMemoryEchoLaunch`.
 */

const REVIEWED_STATUSES: ReadonlySet<string> = new Set(['system-reviewed', 'educator-approved', 'educator-edited']);

/** How many Memory Echoes one launch offers by default (a calm sitting, not a drill). */
export const DEFAULT_MEMORY_ECHO_LIMIT = 5;

export type RetentionProbeSourceKind = 'active-pack' | 'starter-pack' | 'controlled-pack';

export interface ResolvedRetentionProbe {
    probe: DueRetentionProbe;
    /** Battle-ready, reviewed, zero-support `delayed-probe` of exactly `probe.stage`. */
    monster: Monster;
    sourceKind: RetentionProbeSourceKind;
    sourcePackId: string;
    sourcePackTitle?: string;
}

export interface ResolveRetentionProbeOptions {
    /** `undefined` (default) reads `getActiveUnitPack()`; `null` explicitly skips the active pack. */
    activePack?: ReviewedUnitPack | null;
    /** Defaults to every built-in starter chapter. An empty array disables the tier. */
    starterPacks?: readonly ReviewedUnitPack[];
}

export interface MemoryEchoLaunchOptions extends ResolveRetentionProbeOptions {
    now?: number;
    limit?: number;
}

export interface MemoryEchoLaunch {
    /** Due probes before resolution (some may have no reviewed content to carry them). */
    dueCount: number;
    resolved: ResolvedRetentionProbe[];
    /** `resolved.map((item) => item.monsters)`, deduplicated by monster id and context. */
    monsters: Monster[];
    /** Distinct objectives in launch order. */
    objectiveIds: LearningObjectiveId[];
    /** Distinct stages in launch order. */
    stages: RetentionProbeStage[];
    /** Privacy-safe, learner-facing context for the Memory Echo banner (no learner identity). */
    context: string;
    source: 'srs';
}

// --- Pack tiers -----------------------------------------------------------------

function starterPackList(): ReviewedUnitPack[] {
    return STARTER_UNIT_PACKS.map((meta) => meta.pack);
}

/** Starter packs minus any pack already covered by the active pack's `packId`, first occurrence wins. */
function packsAfterActive(activePack: ReviewedUnitPack | null, starterPacks: readonly ReviewedUnitPack[]): ReviewedUnitPack[] {
    const seenPackIds = new Set<string>(activePack ? [activePack.packId] : []);
    const packs: ReviewedUnitPack[] = [];
    starterPacks.forEach((pack) => {
        if (!pack || seenPackIds.has(pack.packId)) return;
        seenPackIds.add(pack.packId);
        packs.push(pack);
    });
    return packs;
}

interface PackTier {
    packs: readonly ReviewedUnitPack[];
    sourceKind: RetentionProbeSourceKind;
}

function resolveActivePack(options?: ResolveRetentionProbeOptions): ReviewedUnitPack | null {
    if (options?.activePack === undefined) return getActiveUnitPack();
    return options.activePack ?? null;
}

// --- Eligibility (the non-negotiable gate) --------------------------------------

function isReviewedItem(item: Pick<UnitPackMonster, 'reviewerStatus'>): boolean {
    return REVIEWED_STATUSES.has(item.reviewerStatus ?? '');
}

/** The exact item a due probe may be carried by. Every tier is filtered through this predicate. */
function isEligibleProbeItem(monster: Monster, probe: DueRetentionProbe): boolean {
    if (monster.assessmentRole !== 'delayed-probe') return false;
    if (monster.probeStage !== probe.stage) return false;
    if (monster.learningObjectiveId !== probe.objectiveId) return false;
    if (!isReviewedItem(monster)) return false;
    // Context isolation: the sentence the family was learned in is never the probe.
    if (probe.originalContextId && monster.contextId === probe.originalContextId) return false;
    return true;
}

/**
 * The identity the store will write on the answer event (`buildLearningEvidenceMetadata` runs on
 * every question before persistence), so comparisons here predict exactly what
 * `probeEventsFor` compares later when it decides whether the probe is closed.
 */
function eventIdentity(monster: Monster): { itemFamilyId: string; equivalenceGroup: string } {
    const metadata = buildLearningEvidenceMetadata({ ...monster, assessmentRole: monster.assessmentRole ?? 'practice' });
    return { itemFamilyId: metadata.itemFamilyId, equivalenceGroup: metadata.equivalenceGroup };
}

function matchesProbeFamily(monster: Monster, probe: DueRetentionProbe): boolean {
    const identity = eventIdentity(monster);
    if (monster.itemFamilyId && identity.itemFamilyId === probe.itemFamilyId) return true;
    return Boolean(monster.equivalenceGroup && identity.equivalenceGroup === probe.equivalenceGroup);
}

/**
 * Fixes the measurement posture of a chosen probe and, for a cross-family stand-in, keeps the
 * probe's family linkage.
 *
 * Why the linkage matters: `buildDueRetentionProbes()` closes a due probe only when a later
 * `delayed-probe` event carries `itemFamilyId === baseline.itemFamilyId` (and the same
 * `probeStage`). When the reviewed stand-in belongs to another family of the same objective, its
 * answer event would otherwise never close the scheduled probe and the learner would be asked again
 * tomorrow. So the stand-in keeps its own authentic `contextId`, question, options, answer key,
 * explanation, hint, interaction payload, distractor coaching, Gremlin, and reviewer status, and
 * is tagged with the *probe's* `itemFamilyId` / `equivalenceGroup`. The Gold Seal ledger
 * (`storyCodex.sealTierForObjective`) judges the answer on its objective and evidence strength, and
 * the distinct-item guard already counts the baseline family once, so nothing is double-counted.
 */
function asProbeMonster(monster: Monster, probe: DueRetentionProbe): Monster {
    const crossFamily = eventIdentity(monster).itemFamilyId !== probe.itemFamilyId;
    return {
        ...monster,
        assessmentRole: 'delayed-probe',
        probeStage: probe.stage,
        supportLevel: 0,
        attemptKind: 'review',
        probeScheduledFor: probe.scheduledFor,
        ...(crossFamily ? { itemFamilyId: probe.itemFamilyId, equivalenceGroup: probe.equivalenceGroup } : {})
    };
}

/**
 * One tier (the active pack, or the whole starter library in chapter order): the first eligible
 * probe of the *same* family anywhere in the tier, else the first eligible probe of the objective
 * and stage in tier order. Deterministic: author order inside a pack, chapter order across packs.
 */
function pickProbeFromTier(tier: PackTier, probe: DueRetentionProbe): { monster: UnitPackMonster; pack: ReviewedUnitPack } | null {
    const eligible = tier.packs.flatMap((pack) =>
        unitPackToMonsters(pack)
            .filter((monster) => isEligibleProbeItem(monster, probe))
            .map((monster) => ({ monster, pack })));
    if (eligible.length === 0) return null;
    const chosen = eligible.find((entry) => matchesProbeFamily(entry.monster, probe)) ?? eligible[0];
    return { monster: asProbeMonster(chosen.monster, probe) as UnitPackMonster, pack: chosen.pack };
}

/**
 * `getControlledProbeItem` re-tags whichever family variant it lands on as a probe of the requested
 * stage. That is its own contract for the daily plan, but this resolver serves items as measurement
 * evidence, so it accepts the result only when the underlying variant was *authored* as a
 * `delayed-probe` of this very stage — a practice or other-stage variant re-labelled as a probe
 * would be exactly the promotion this module exists to prevent.
 */
function pickControlledProbe(probe: DueRetentionProbe): Monster | null {
    const selected = getControlledProbeItem({
        objectiveId: probe.objectiveId,
        itemFamilyId: probe.itemFamilyId,
        equivalenceGroup: probe.equivalenceGroup,
        originalContextId: probe.originalContextId,
        stage: probe.stage
    });
    if (!selected || !isEligibleProbeItem(selected, probe)) return null;
    const authored = CONTROLLED_CONTENT_ITEMS.find((item) => item.id === selected.id);
    if (!authored || authored.assessmentRole !== 'delayed-probe' || authored.variantRole !== probe.stage) return null;
    return asProbeMonster(selected, probe);
}

// --- Public resolver --------------------------------------------------------------

function isResolvableProbe(probe: DueRetentionProbe | null | undefined): probe is DueRetentionProbe {
    if (!probe) return false;
    return isKnownObjectiveId(probe.objectiveId) && (probe.stage === 'day-1' || probe.stage === 'day-7');
}

/**
 * Resolves one due retention probe into a launchable, reviewed, zero-support `delayed-probe`, or
 * `null` when no reviewed content can carry it without breaking an invariant. Search order:
 * active pack → starter packs as one tier (deduplicated by `packId`, chapter order) → controlled
 * pack. The tier order dominates: an active-pack probe of another family of the same objective
 * is served before a starter chapter's same-family probe, because the active pack is the content
 * the learner (or their educator) chose to work in right now.
 */
export function resolveRetentionProbeItem(
    probe: DueRetentionProbe,
    options?: ResolveRetentionProbeOptions
): ResolvedRetentionProbe | null {
    if (!isResolvableProbe(probe)) return null;
    const activePack = resolveActivePack(options);
    const tiers: PackTier[] = [
        { packs: activePack ? [activePack] : [], sourceKind: 'active-pack' },
        { packs: packsAfterActive(activePack, options?.starterPacks ?? starterPackList()), sourceKind: 'starter-pack' }
    ];
    for (const tier of tiers) {
        const hit = pickProbeFromTier(tier, probe);
        if (hit) {
            return {
                probe,
                monster: hit.monster,
                sourceKind: tier.sourceKind,
                sourcePackId: hit.pack.packId,
                sourcePackTitle: hit.pack.title
            };
        }
    }
    const controlled = pickControlledProbe(probe);
    if (!controlled) return null;
    return { probe, monster: controlled, sourceKind: 'controlled-pack', sourcePackId: CONTROLLED_CONTENT_PACK_ID };
}

// --- Memory Echo launch -----------------------------------------------------------

function unique<T>(values: readonly T[]): T[] {
    const seen = new Set<T>();
    const result: T[] = [];
    values.forEach((value) => {
        if (seen.has(value)) return;
        seen.add(value);
        result.push(value);
    });
    return result;
}

function memoryEchoContext(resolved: readonly ResolvedRetentionProbe[], dueCount: number): string {
    const unresolved = Math.max(0, dueCount - resolved.length);
    const pending = unresolved > 0
        ? ` (${unresolved} more due, waiting for reviewed probe content)`
        : '';
    if (resolved.length === 0) {
        return unresolved > 0
            ? `Memory Echo: ${unresolved} retention check${unresolved === 1 ? '' : 's'} due, waiting for reviewed probe content.`
            : 'Memory Echo: no retention checks are due right now.';
    }
    const skills = unique(resolved.map((item) => objectiveTitle(item.probe.objectiveId)));
    const stageCounts = resolved.reduce((counts, item) => {
        counts[item.probe.stage] += 1;
        return counts;
    }, { 'day-1': 0, 'day-7': 0 } as Record<RetentionProbeStage, number>);
    const stages = (['day-1', 'day-7'] as const)
        .filter((stage) => stageCounts[stage] > 0)
        .map((stage) => `${stage === 'day-1' ? '24-hour' : '7-day'} ×${stageCounts[stage]}`);
    const sourceTitles = unique(resolved.map((item) => item.sourcePackTitle ?? item.sourcePackId));
    const sources = sourceTitles.map((title) => {
        const count = resolved.filter((item) => (item.sourcePackTitle ?? item.sourcePackId) === title).length;
        return `${title} (${count})`;
    });
    return [
        `Memory Echo: ${resolved.length} retention check${resolved.length === 1 ? '' : 's'} ready${pending}`,
        'No-hint, zero-support checks of skills you already learned. A correct answer earns retention evidence toward a Gold Seal; a miss only schedules a later retry.',
        `Skills: ${skills.join(', ')}`,
        `Stages: ${stages.join(', ')}`,
        `Sources: ${sources.join(' + ')}`
    ].join('\n');
}

/**
 * Everything the Learner Desk / Memory Echo UI needs for one sitting: the due probes, the
 * launchable monsters that carry them (deduplicated by monster id and context, most overdue
 * first, at most `limit`), and a privacy-safe banner context. Pure; nothing is persisted here.
 */
export function buildMemoryEchoLaunch(events: LearningEvent[], options: MemoryEchoLaunchOptions = {}): MemoryEchoLaunch {
    const now = typeof options.now === 'number' ? options.now : Date.now();
    const limit = typeof options.limit === 'number' && Number.isFinite(options.limit)
        ? Math.max(0, Math.floor(options.limit))
        : DEFAULT_MEMORY_ECHO_LIMIT;
    const due = buildDueRetentionProbes(Array.isArray(events) ? events : [], now);

    const resolved: ResolvedRetentionProbe[] = [];
    const seenMonsterIds = new Set<number>();
    const seenContextIds = new Set<string>();
    for (const probe of due) {
        if (resolved.length >= limit) break;
        const item = resolveRetentionProbeItem(probe, { activePack: options.activePack, starterPacks: options.starterPacks });
        if (!item) continue;
        const contextKey = item.monster.contextId ?? `monster:${item.monster.id}`;
        if (seenMonsterIds.has(item.monster.id) || seenContextIds.has(contextKey)) continue;
        seenMonsterIds.add(item.monster.id);
        seenContextIds.add(contextKey);
        resolved.push(item);
    }

    return {
        dueCount: due.length,
        resolved,
        monsters: resolved.map((item) => item.monster),
        objectiveIds: unique(resolved.map((item) => item.probe.objectiveId)),
        stages: unique(resolved.map((item) => item.probe.stage)),
        context: memoryEchoContext(resolved, due.length),
        source: 'srs'
    };
}

// --- Offline measurement coverage audit (powers Q02, Q07, Q11) --------------------

export type MeasurementSlot = 'practice' | 'day-1' | 'day-7' | 'transfer';

export const MEASUREMENT_SLOTS: readonly MeasurementSlot[] = ['practice', 'day-1', 'day-7', 'transfer'];

export type MeasurementSlotCounts = Record<MeasurementSlot, number>;

export interface ObjectiveMeasurementCoverage {
    objectiveId: LearningObjectiveId;
    title: string;
    /** Reviewed items per slot, summed across the summarised packs. */
    counts: MeasurementSlotCounts;
    /** Distinct content families per slot: how many different targets a probe could echo. */
    families: MeasurementSlotCounts;
    missingSlots: MeasurementSlot[];
}

export interface MissingMeasurementSlot {
    objectiveId: LearningObjectiveId;
    slot: MeasurementSlot;
}

export interface PackMeasurementCoverage {
    packId: string;
    title: string;
    itemCount: number;
    objectives: Record<LearningObjectiveId, MeasurementSlotCounts>;
}

export interface OfflineMeasurementCoverage {
    packCount: number;
    itemCount: number;
    totals: MeasurementSlotCounts;
    /** One entry per canonical objective, in catalog order. */
    objectives: ObjectiveMeasurementCoverage[];
    packs: PackMeasurementCoverage[];
    /** Every `(objective, slot)` with zero reviewed items across the summarised packs. */
    missingSlots: MissingMeasurementSlot[];
    /** True only when every canonical objective has at least one reviewed item in every slot. */
    complete: boolean;
}

function emptySlotCounts(): MeasurementSlotCounts {
    return { practice: 0, 'day-1': 0, 'day-7': 0, transfer: 0 };
}

/** The measurement slot a reviewed pack item belongs to, or `undefined` when it counts for none. */
export function measurementSlotForItem(item: Pick<UnitPackItem, 'assessmentRole' | 'probeStage' | 'reviewerStatus'>): MeasurementSlot | undefined {
    if (!REVIEWED_STATUSES.has(item.reviewerStatus ?? '')) return undefined;
    if (item.assessmentRole === 'practice') return 'practice';
    if (item.assessmentRole === 'transfer') return 'transfer';
    if (item.assessmentRole === 'delayed-probe') {
        return item.probeStage === 'day-1' || item.probeStage === 'day-7' ? item.probeStage : undefined;
    }
    return undefined;
}

/**
 * Pure audit of what a learner can earn offline from a set of reviewed packs (defaults to the
 * built-in starter library): for each of the seven canonical objectives, how many reviewed
 * `practice`, `day-1`, `day-7`, and `transfer` items exist, which families they cover, and which
 * `(objective, slot)` pairs are empty. A Gold Seal needs independent practice to learn from plus
 * a probe or transfer item in a distinct context, so an empty slot is a seal that cannot be earned
 * without another content source.
 */
export function summarizeOfflineMeasurementCoverage(packs: readonly ReviewedUnitPack[] = starterPackList()): OfflineMeasurementCoverage {
    const seenPackIds = new Set<string>();
    const familySets = new Map<LearningObjectiveId, Record<MeasurementSlot, Set<string>>>();
    const packSummaries: PackMeasurementCoverage[] = [];
    let itemCount = 0;

    packs.forEach((pack) => {
        if (!pack || seenPackIds.has(pack.packId)) return;
        seenPackIds.add(pack.packId);
        const perPack = Object.fromEntries(LEARNING_OBJECTIVES.map((objective) => [objective.objectiveId, emptySlotCounts()])) as Record<LearningObjectiveId, MeasurementSlotCounts>;
        const seenItemIds = new Set<string>();
        pack.items.forEach((item) => {
            if (!item || seenItemIds.has(item.id)) return;
            const slot = measurementSlotForItem(item);
            if (!slot || !isKnownObjectiveId(item.learningObjectiveId)) return;
            seenItemIds.add(item.id);
            perPack[item.learningObjectiveId][slot] += 1;
            itemCount += 1;
            let slots = familySets.get(item.learningObjectiveId);
            if (!slots) {
                slots = { practice: new Set(), 'day-1': new Set(), 'day-7': new Set(), transfer: new Set() };
                familySets.set(item.learningObjectiveId, slots);
            }
            slots[slot].add(item.itemFamilyId);
        });
        packSummaries.push({ packId: pack.packId, title: pack.title, itemCount: seenItemIds.size, objectives: perPack });
    });

    const totals = emptySlotCounts();
    const objectives: ObjectiveMeasurementCoverage[] = LEARNING_OBJECTIVES.map((objective) => {
        const counts = emptySlotCounts();
        packSummaries.forEach((pack) => MEASUREMENT_SLOTS.forEach((slot) => { counts[slot] += pack.objectives[objective.objectiveId][slot]; }));
        const families = Object.fromEntries(MEASUREMENT_SLOTS.map((slot) => [slot, familySets.get(objective.objectiveId)?.[slot].size ?? 0])) as MeasurementSlotCounts;
        MEASUREMENT_SLOTS.forEach((slot) => { totals[slot] += counts[slot]; });
        return {
            objectiveId: objective.objectiveId,
            title: objective.title,
            counts,
            families,
            missingSlots: MEASUREMENT_SLOTS.filter((slot) => counts[slot] === 0)
        };
    });
    const missingSlots = objectives.flatMap((entry) => entry.missingSlots.map((slot) => ({ objectiveId: entry.objectiveId, slot })));

    return {
        packCount: packSummaries.length,
        itemCount,
        totals,
        objectives,
        packs: packSummaries,
        missingSlots,
        complete: missingSlots.length === 0
    };
}
