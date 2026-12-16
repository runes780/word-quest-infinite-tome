import { GRAMMAR_FORM_OBJECTIVE_IDS, questionStemLeaksAnswer } from './controlledContentPack';
import type { DistractorFeedbackEntry } from './distractorFeedback';
import { getGremlin, gremlinForObjective, gremlinName, type GremlinProfile } from './gremlins';
import type { ContentReviewerStatus } from './learningEvidenceContract';
import { objectiveTitle } from './learningObjectives';
import { wrongOptionsOf } from './printableWorksheet';
import type { UnitPackItem } from './unitPack';

/**
 * Educator sign-off engine · Classroom Ecosystem V4 / R03.
 *
 * The one human gate before any classroom pilot is an educator reading every built-in item and
 * upgrading it from `system-reviewed` to `educator-approved`. This module is the pure,
 * deterministic heart of that gate: it audits one studio item, summarises a whole selection, and
 * stamps only what the educator explicitly approved.
 *
 *  - `inspectStudioItemForSignOff` runs five pedagogical audits on an item. Three of them are
 *    *blocking* (a grammar stem that prints its answer, a hint that gives the answer away, and an
 *    invalid measurement context for a Memory Echo or Transfer item): while any of them fails the
 *    item cannot be approved. Two are *advisory* (bilingual coaching on every wrong option, and
 *    a Misconception Gremlin): worth a look, never a veto.
 *  - `summarizePackSignOff` applies the honesty rule: a pack is `educator-approved` only when
 *    every enabled item carries an explicit approval. Nothing is ever auto-stamped, and there is
 *    no "approve all without reading" shortcut anywhere in this module.
 *  - `applyEducatorSignOffToItems` upgrades exactly the approved items and leaves every other
 *    status untouched.
 *
 * Nothing here touches Dexie, React, the network, or a learning record, and nothing here stores a
 * teacher name, email, school, or device detail: an approval is an anonymous workflow stamp
 * (`educator-approved`) and nothing more.
 */

export type ItemQualityCheckId =
    | 'no-stem-leak'
    | 'no-hint-leak'
    | 'distractor-coaching'
    | 'gremlin-tagged'
    | 'measurement-context';

export interface ItemQualityCheck {
    id: ItemQualityCheckId;
    passed: boolean;
    /** English, teacher-facing explanation of what was checked and what was found. */
    detail: string;
    /** Simplified Chinese twin of `detail`. */
    detailZh: string;
}

export interface ItemSignOffInspection {
    /** Always the five checks, always in `ITEM_QUALITY_CHECK_IDS` order. */
    checks: ItemQualityCheck[];
    /** The failed checks that veto approval. */
    blockingIssues: ItemQualityCheck[];
    /** `true` iff `blockingIssues` is empty (advisories never veto). */
    readyToApprove: boolean;
}

export type PackSignOffReviewerStatus = Extract<ContentReviewerStatus, 'educator-approved' | 'system-reviewed' | 'educator-edited'>;

export interface PackSignOffSummary {
    /** Enabled items in the selection. */
    total: number;
    /** Enabled items whose key is in `approvedKeys`. */
    approvedCount: number;
    /** `total - approvedCount`. */
    remainingCount: number;
    /** `true` iff `total > 0 && approvedCount === total`. */
    allApproved: boolean;
    /**
     * The honest pack-level status: `educator-approved` only when every item is approved;
     * otherwise `educator-edited` when any item carries that status, else `system-reviewed`.
     */
    packReviewerStatus: PackSignOffReviewerStatus;
}

/** Checklist order, pinned so the UI and the tests agree on what "all five checks" means. */
export const ITEM_QUALITY_CHECK_IDS: readonly ItemQualityCheckId[] = [
    'no-stem-leak',
    'no-hint-leak',
    'distractor-coaching',
    'gremlin-tagged',
    'measurement-context'
];

const BLOCKING_CHECK_IDS: ReadonlySet<ItemQualityCheckId> = new Set<ItemQualityCheckId>([
    'no-stem-leak',
    'no-hint-leak',
    'measurement-context'
]);

/** True for the checks whose failure vetoes approval (the other two are advisories). */
export function isBlockingSignOffCheck(id: ItemQualityCheckId): boolean {
    return BLOCKING_CHECK_IDS.has(id);
}

/** Measurement roles whose evidence is only creditable when the item is reviewed and independent. */
const MEASUREMENT_ROLES: ReadonlySet<UnitPackItem['assessmentRole']> = new Set(['delayed-probe', 'transfer']);

// --- Item audits ---------------------------------------------------------------

/** Own-property lookup, so an option text such as `constructor` can never shadow a coaching entry. */
function coachingFor(item: UnitPackItem, option: string): DistractorFeedbackEntry | undefined {
    const map = item.distractorFeedback;
    if (!map || !Object.prototype.hasOwnProperty.call(map, option)) return undefined;
    return map[option];
}

/** A coaching entry counts only when both languages carry a usable tip. */
export function hasBilingualCoaching(entry: DistractorFeedbackEntry | undefined): boolean {
    return Boolean(entry && entry.tip.trim() && entry.tipZh && entry.tipZh.trim());
}

function quoteList(values: readonly string[], separator: ', ' | '、' = ', '): string {
    return values.map((value) => `“${value}”`).join(separator);
}

/** `no-stem-leak` (blocking): a grammar-form stem must never print the answer it tests. */
function stemLeakCheck(item: UnitPackItem): ItemQualityCheck {
    const answer = item.correctAnswer.trim();
    const grammarForm = GRAMMAR_FORM_OBJECTIVE_IDS.includes(item.learningObjectiveId) || item.type === 'grammar';
    if (!grammarForm) {
        return {
            id: 'no-stem-leak',
            passed: true,
            detail: `Not a grammar-form objective (${objectiveTitle(item.learningObjectiveId, 'en')}), so the stem may quote the passage or the target word.`,
            detailZh: `不是语法形式目标（${objectiveTitle(item.learningObjectiveId, 'zh')}），题干可以引用原文或目标词。`
        };
    }
    if (questionStemLeaksAnswer(item.question, answer)) {
        return {
            id: 'no-stem-leak',
            passed: false,
            detail: `The stem prints the answer "${answer}". A grammar-form stem must offer the base form or a clue instead.`,
            detailZh: `题干直接印出了答案“${answer}”。语法形式题的题干应给出动词原形或线索。`
        };
    }
    return {
        id: 'no-stem-leak',
        passed: true,
        detail: `The stem never prints the answer "${answer}".`,
        detailZh: `题干没有印出答案“${answer}”。`
    };
}

/** `no-hint-leak` (blocking): a hint that prints the answer hands it over before the learner thinks. */
function hintLeakCheck(item: UnitPackItem): ItemQualityCheck {
    const answer = item.correctAnswer.trim();
    const hint = item.hint?.trim();
    if (!hint) {
        return {
            id: 'no-hint-leak',
            passed: true,
            detail: 'No hint, so nothing can give the answer away.',
            detailZh: '没有提示，不会泄露答案。'
        };
    }
    if (questionStemLeaksAnswer(hint, answer)) {
        return {
            id: 'no-hint-leak',
            passed: false,
            detail: `The hint prints the answer "${answer}". Point to the clue instead.`,
            detailZh: `提示印出了答案“${answer}”。请改为指向线索。`
        };
    }
    return {
        id: 'no-hint-leak',
        passed: true,
        detail: `The hint does not print the answer "${answer}".`,
        detailZh: `提示没有印出答案“${answer}”。`
    };
}

/** `distractor-coaching` (advisory): every wrong option should explain, bilingually, why it tempted. */
function distractorCoachingCheck(item: UnitPackItem): ItemQualityCheck {
    const wrongOptions = wrongOptionsOf(item);
    const uncoached = wrongOptions.filter((option) => !hasBilingualCoaching(coachingFor(item, option)));
    const coached = wrongOptions.length - uncoached.length;
    if (uncoached.length === 0) {
        return {
            id: 'distractor-coaching',
            passed: true,
            detail: `All ${wrongOptions.length} wrong options have bilingual coaching.`,
            detailZh: `${wrongOptions.length} 个错误选项都有双语辅导。`
        };
    }
    return {
        id: 'distractor-coaching',
        passed: false,
        detail: `Bilingual coaching covers ${coached} of ${wrongOptions.length} wrong options. No bilingual tip for ${quoteList(uncoached)}.`,
        detailZh: `${wrongOptions.length} 个错误选项中有 ${coached} 个有双语辅导。以下选项没有双语提示：${quoteList(uncoached, '、')}。`
    };
}

export interface ResolvedItemGremlin {
    gremlin: GremlinProfile | undefined;
    /** Where the Gremlin came from: the item's own `gremlinId`, a Spot & Fix payload, or the objective. */
    source: 'attached' | 'payload' | 'objective' | 'none';
    /** Set when the item names a Gremlin id that is not in the registry. */
    invalidId?: string;
}

/** The Misconception Gremlin an item carries, or the one responsible for its objective. */
export function resolveItemGremlin(item: UnitPackItem): ResolvedItemGremlin {
    if (item.gremlinId !== undefined) {
        const attached = getGremlin(item.gremlinId);
        if (attached) return { gremlin: attached, source: 'attached' };
        return { gremlin: gremlinForObjective(item.learningObjectiveId), source: 'none', invalidId: item.gremlinId };
    }
    const payload = item.interactionPayload;
    if (payload?.kind === 'spot-fix' && payload.gremlinId) {
        const fromPayload = getGremlin(payload.gremlinId);
        if (fromPayload) return { gremlin: fromPayload, source: 'payload' };
    }
    const byObjective = gremlinForObjective(item.learningObjectiveId);
    if (byObjective) return { gremlin: byObjective, source: 'objective' };
    return { gremlin: undefined, source: 'none' };
}

/** `gremlin-tagged` (advisory): a Gremlin turns a mistake into a story; its absence is a gap, not a danger. */
function gremlinCheck(item: UnitPackItem): ItemQualityCheck {
    const resolved = resolveItemGremlin(item);
    const { gremlin } = resolved;
    if (resolved.invalidId !== undefined) {
        return {
            id: 'gremlin-tagged',
            // An unknown id is a slip to fix; the objective's own Gremlin is what the item would fall back to.
            passed: false,
            detail: `Unknown Gremlin id "${resolved.invalidId}". Fix it, or clear it to use ${gremlin ? gremlinName(gremlin, 'en') : 'no Gremlin'}.`,
            detailZh: `未知的捣蛋鬼编号“${resolved.invalidId}”。请修正，或清除后改用${gremlin ? gremlinName(gremlin, 'zh') : '不挂载捣蛋鬼'}。`
        };
    }
    if (!gremlin) {
        return {
            id: 'gremlin-tagged',
            passed: false,
            detail: `No Gremlin owns the objective ${objectiveTitle(item.learningObjectiveId, 'en')}.`,
            detailZh: `没有捣蛋鬼负责目标“${objectiveTitle(item.learningObjectiveId, 'zh')}”。`
        };
    }
    const sourceLabel = resolved.source === 'attached'
        ? 'Attached'
        : resolved.source === 'payload'
            ? 'Attached to the Spot & Fix sentence'
            : 'Resolved from the objective';
    const sourceLabelZh = resolved.source === 'attached'
        ? '已挂载'
        : resolved.source === 'payload'
            ? '已挂载在排雷修复句上'
            : '由目标自动匹配';
    return {
        id: 'gremlin-tagged',
        passed: true,
        detail: `${sourceLabel}: ${gremlinName(gremlin, 'en')}.`,
        detailZh: `${sourceLabelZh}：${gremlinName(gremlin, 'zh')}。`
    };
}

const STAGE_LABEL: Record<'day-1' | 'day-7', { en: string; zh: string }> = {
    'day-1': { en: '24h', zh: '24 小时' },
    'day-7': { en: '7d', zh: '7 天' }
};

const DISTANCE_LABEL: Record<'near' | 'far', { en: string; zh: string }> = {
    near: { en: 'near', zh: '近距离' },
    far: { en: 'far', zh: '远距离' }
};

/**
 * `measurement-context` (blocking): a Memory Echo or Transfer item is only evidence when it is
 * answered independently (support level 0), anchored to a context, and carries a valid stage or
 * distance. Anything else would credit a learner for supported or unanchored work.
 */
function measurementContextCheck(item: UnitPackItem): ItemQualityCheck {
    const role = item.assessmentRole;
    if (!MEASUREMENT_ROLES.has(role)) {
        return {
            id: 'measurement-context',
            passed: true,
            detail: 'Practice item: no measurement context is required for approval.',
            detailZh: '练习题：通过前不需要测量语境。'
        };
    }
    const problems: Array<{ en: string; zh: string }> = [];
    if (item.supportLevel !== 0) {
        problems.push({ en: `the support level is ${item.supportLevel}, but a measurement item must be independent (0)`, zh: `支架等级为 ${item.supportLevel}，而测量题必须独立作答（0）` });
    }
    if (!item.contextId || !item.contextId.trim()) {
        problems.push({ en: 'the context id is empty', zh: '语境编号为空' });
    }
    if (role === 'delayed-probe' && item.probeStage !== 'day-1' && item.probeStage !== 'day-7') {
        problems.push({ en: 'the probe stage is missing or invalid (it must be day-1 or day-7)', zh: '探测阶段缺失或无效（应为 day-1 或 day-7）' });
    }
    if (role === 'transfer' && item.transferDistance !== 'near' && item.transferDistance !== 'far') {
        problems.push({ en: `the transfer distance is "${item.transferDistance ?? ''}", but a transfer item needs near or far`, zh: `迁移距离为“${item.transferDistance ?? ''}”，而迁移题需要 near 或 far` });
    }
    if (problems.length > 0) {
        return {
            id: 'measurement-context',
            passed: false,
            detail: `Not valid measurement evidence: ${problems.map((problem) => problem.en).join('; ')}.`,
            detailZh: `不能作为有效的测量证据：${problems.map((problem) => problem.zh).join('；')}。`
        };
    }
    const contextId = item.contextId.trim();
    if (role === 'delayed-probe') {
        const stage = STAGE_LABEL[item.probeStage as 'day-1' | 'day-7'];
        return {
            id: 'measurement-context',
            passed: true,
            detail: `Memory echo (${stage.en}): independent (support level 0), context "${contextId}".`,
            detailZh: `记忆回声（${stage.zh}）：独立作答（支架等级 0），语境“${contextId}”。`
        };
    }
    const distance = DISTANCE_LABEL[item.transferDistance as 'near' | 'far'];
    return {
        id: 'measurement-context',
        passed: true,
        detail: `Transfer (${distance.en}): independent (support level 0), context "${contextId}".`,
        detailZh: `迁移（${distance.zh}）：独立作答（支架等级 0），语境“${contextId}”。`
    };
}

/**
 * Runs the five deterministic audits on one studio item. Pure: the same item always yields the
 * same checklist, and the result never depends on time, storage, or UI state.
 */
export function inspectStudioItemForSignOff(item: UnitPackItem): ItemSignOffInspection {
    const checks: ItemQualityCheck[] = [
        stemLeakCheck(item),
        hintLeakCheck(item),
        distractorCoachingCheck(item),
        gremlinCheck(item),
        measurementContextCheck(item)
    ];
    const blockingIssues = checks.filter((check) => !check.passed && BLOCKING_CHECK_IDS.has(check.id));
    return { checks, blockingIssues, readyToApprove: blockingIssues.length === 0 };
}

// --- Pack summary --------------------------------------------------------------

/**
 * Summarises an educator's sign-off over the enabled items.
 *
 * Honesty rule (non-negotiable): `packReviewerStatus` is `'educator-approved'` only when
 * `total > 0 && approvedCount === total`, i.e. every single enabled item was explicitly approved.
 * A key that matches no item never counts, an empty selection is never approved, and nothing is
 * ever auto-stamped.
 */
export function summarizePackSignOff(
    items: readonly UnitPackItem[],
    approvedKeys: ReadonlySet<string>,
    keyOf: (item: UnitPackItem, idx: number) => string
): PackSignOffSummary {
    const total = items.length;
    let approvedCount = 0;
    let anyEdited = false;
    items.forEach((item, index) => {
        if (approvedKeys.has(keyOf(item, index))) approvedCount += 1;
        if (item.reviewerStatus === 'educator-edited') anyEdited = true;
    });
    const allApproved = total > 0 && approvedCount === total;
    const packReviewerStatus: PackSignOffReviewerStatus = allApproved ? 'educator-approved' : anyEdited ? 'educator-edited' : 'system-reviewed';
    return { total, approvedCount, remainingCount: total - approvedCount, allApproved, packReviewerStatus };
}

/**
 * The items exactly as an export should carry them: approved items are stamped
 * `'educator-approved'`; every other item keeps its own status untouched. Only `reviewerStatus`
 * changes — no field is added, so nothing personal can ride along on an approval.
 */
export function applyEducatorSignOffToItems(
    items: readonly { key: string; item: UnitPackItem }[],
    approvedKeys: ReadonlySet<string>
): UnitPackItem[] {
    return items.map(({ key, item }) => (approvedKeys.has(key) && item.reviewerStatus !== 'educator-approved'
        ? { ...item, reviewerStatus: 'educator-approved' }
        : item));
}
