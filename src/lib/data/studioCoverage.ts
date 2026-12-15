import { LEARNING_OBJECTIVES } from './learningObjectives';
import {
    MEASUREMENT_SLOTS,
    summarizeOfflineMeasurementCoverage,
    type OfflineMeasurementCoverage,
    type PackMeasurementCoverage
} from './retentionProbeResolver';
import { STARTER_UNIT_PACKS } from './starterUnitPacks';
import { UNIT_PACK_FORMAT, UNIT_PACK_VERSION, type ReviewedUnitPack, type UnitPackItem } from './unitPack';

/**
 * Pack Studio coverage helpers · Pedagogy V3 / Q07.
 *
 * The studio's Measurement Readiness Matrix answers one question for a teacher: "if I export this
 * selection, which of the 7 × 4 offline Gold-Seal slots can a learner still earn?" The counting is
 * not re-implemented here. Every helper builds a plain `ReviewedUnitPack` view over the educator's
 * live selection and hands it to `summarizeOfflineMeasurementCoverage`, the single source of truth
 * for measurement-slot counting (Q01 / Q02), so the studio can never disagree with the resolver,
 * the dashboard audit, or the tests that pin the starter library at 28 / 28.
 *
 * Pure: no React, storage, clock, or validation. The pack validator stays the export gate; these
 * views only audit assessment roles, probe stages, and reviewer statuses exactly as authored, so a
 * toggled-off item is gone, an edited item is counted as edited, and an unreviewed measurement item
 * counts for nothing (the same rule the resolver applies before it serves a probe).
 */

/** Every `(objective, slot)` pair a learner can fill offline: 7 objectives × 4 slots = 28. */
export const MEASUREMENT_SLOT_TOTAL: number = LEARNING_OBJECTIVES.length * MEASUREMENT_SLOTS.length;

/** Fixed timestamp for the studio's in-memory pack views; they are never exported or persisted. */
const STUDIO_VIEW_CREATED_AT = '1970-01-01T00:00:00.000Z';

export interface StudioPackMeta {
    packId: string;
    title: string;
}

export interface FilledSlotCount {
    filled: number;
    total: number;
}

/** How much of the matrix one pack fills: distinct objectives it touches and `(objective, slot)` pairs it covers. */
export interface PackContribution {
    objectives: number;
    slots: number;
}

/**
 * A lightweight `ReviewedUnitPack` view over a selection of items. Items are passed through
 * untouched (same ids, roles, probe stages, and reviewer statuses the educator authored or edited);
 * the summariser applies its own reviewed-status gate and per-pack duplicate-id rule.
 */
export function buildStudioPackView(items: readonly UnitPackItem[], packMeta: StudioPackMeta): ReviewedUnitPack {
    return {
        format: UNIT_PACK_FORMAT,
        version: UNIT_PACK_VERSION,
        packId: packMeta.packId,
        title: packMeta.title,
        reviewerStatus: 'educator-edited',
        createdAt: STUDIO_VIEW_CREATED_AT,
        items: items.filter(Boolean)
    };
}

/**
 * Offline measurement coverage of the educator's current selection (edited items in place,
 * toggled-off items already removed by the studio). One pack in, one pack summarised.
 */
export function summarizeSelectedStudioItems(items: readonly UnitPackItem[], packMeta: StudioPackMeta): OfflineMeasurementCoverage {
    return summarizeOfflineMeasurementCoverage([buildStudioPackView(items, packMeta)]);
}

/**
 * The true combined offline readiness if this selection were exported and deployed: when
 * `activePackId` is one of the four built-in chapters, that chapter is replaced in place by the
 * live draft (the studio edits a chapter in place, and the resolver also treats an active pack with
 * a chapter's id as that chapter); any other id is a custom pack, which is prepended beside the
 * untouched library exactly as the resolver would layer an imported active pack over the starters.
 * Chapter order is preserved either way.
 */
export function summarizeStarterLibraryWithDraft(activePackId: string, selectedItems: readonly UnitPackItem[], activeTitle: string): OfflineMeasurementCoverage {
    const draft = buildStudioPackView(selectedItems, { packId: activePackId, title: activeTitle });
    const replacesChapter = STARTER_UNIT_PACKS.some((meta) => meta.pack.packId === activePackId);
    const packs: ReviewedUnitPack[] = replacesChapter
        ? STARTER_UNIT_PACKS.map((meta) => (meta.pack.packId === activePackId ? draft : meta.pack))
        : [draft, ...STARTER_UNIT_PACKS.map((meta) => meta.pack)];
    return summarizeOfflineMeasurementCoverage(packs);
}

/** `filled = total - missingSlots.length`, where `total` is the canonical 7 × 4 = 28. */
export function countFilledSlots(coverage: OfflineMeasurementCoverage): FilledSlotCount {
    const total = MEASUREMENT_SLOT_TOTAL;
    return { filled: Math.max(0, total - coverage.missingSlots.length), total };
}

/** How many objectives and `(objective, slot)` pairs one pack summary contributes. */
export function countPackContribution(pack: PackMeasurementCoverage): PackContribution {
    let slots = 0;
    let objectives = 0;
    LEARNING_OBJECTIVES.forEach((objective) => {
        const filled = MEASUREMENT_SLOTS.filter((slot) => (pack.objectives[objective.objectiveId]?.[slot] ?? 0) > 0).length;
        slots += filled;
        if (filled > 0) objectives += 1;
    });
    return { objectives, slots };
}
