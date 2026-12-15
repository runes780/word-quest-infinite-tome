import type { Monster } from '@/store/gameStore';
import type { LearningEventSource } from '@/db/db';
import { loadPracticePlanStepLaunch } from './practicePlanRunner';
import type { PracticePlanStep } from './dailyPracticePlan';
import type {
    LearningRunNode,
    LearningRunState
} from './learningRunEngine';
import { buildLearningEvidenceMetadata } from './learningEvidenceContract';
import { getStarterPackMeta, STARTER_UNIT_PACKS } from './starterUnitPacks';
import { parseUnitPackJson, selectSessionItems, unitPackToMonsters, type ReviewedUnitPack, type UnitPackMonster } from './unitPack';

export interface LearningRunNodeLaunch {
    monsters: Monster[];
    context: string;
    source: LearningEventSource;
    usedFallback: boolean;
}

// --- Active unit pack (zero-key import) -------------------------------------
// InputSection (T11) registers an imported `.wqpack.json` here; the adapter
// draws from it when a node's objective and role match. In-memory first, with a
// best-effort sessionStorage mirror so a reload inside the same tab keeps it.

const ACTIVE_PACK_STORAGE_KEY = 'word-quest-active-unit-pack';
let activeUnitPack: ReviewedUnitPack | null = null;

function readStoredPack(): ReviewedUnitPack | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = window.sessionStorage.getItem(ACTIVE_PACK_STORAGE_KEY);
        if (!raw) return null;
        // Re-validate on read: storage is outside the trust boundary.
        const result = parseUnitPackJson(raw);
        return result.valid && result.pack ? result.pack : null;
    } catch {
        return null;
    }
}

export function setActiveUnitPack(pack: ReviewedUnitPack | null): void {
    activeUnitPack = pack;
    if (typeof window === 'undefined') return;
    try {
        if (pack) window.sessionStorage.setItem(ACTIVE_PACK_STORAGE_KEY, JSON.stringify(pack));
        else window.sessionStorage.removeItem(ACTIVE_PACK_STORAGE_KEY);
    } catch {
        // Storage unavailable (private mode / quota): the in-memory copy still works.
    }
}

export function getActiveUnitPack(): ReviewedUnitPack | null {
    if (activeUnitPack) return activeUnitPack;
    activeUnitPack = readStoredPack();
    return activeUnitPack;
}

// --- Pack-aware node launch --------------------------------------------------

const REVIEWED_STATUSES: ReadonlySet<string> = new Set(['system-reviewed', 'educator-approved', 'educator-edited']);

type StepRole = 'practice' | 'delayed-probe' | 'transfer' | 'review';

function roleForStep(step: PracticePlanStep): StepRole {
    if (step.assessmentRole === 'delayed-probe' || step.assessmentRole === 'transfer' || step.assessmentRole === 'practice') {
        return step.assessmentRole;
    }
    if (step.type === 'transfer') return 'transfer';
    if (step.type === 'review') return 'review';
    return 'practice';
}

/**
 * The one admission rule for pack items in a node: exact objective + exact role. Practice items
 * are never promoted into measurement roles, measurement items must be reviewed (the pack
 * validator already guarantees it; this is defence in depth), and a delayed probe never reuses
 * the original context. Shared by the single-pack and cross-pack selectors.
 */
function matchesStepRole(monster: UnitPackMonster, step: PracticePlanStep, role: StepRole): boolean {
    if (monster.learningObjectiveId !== step.objectiveId || monster.assessmentRole !== role) return false;
    if (role === 'practice') return true;
    if (!REVIEWED_STATUSES.has(monster.reviewerStatus ?? '')) return false;
    if (role === 'delayed-probe') {
        if (monster.probeStage !== step.probeStage) return false;
        if (step.originalContextId && monster.contextId === step.originalContextId) return false;
    }
    return true;
}

/**
 * Pack items for a node: exact objective + exact role. Practice items are never
 * promoted into measurement roles, measurement items must be reviewed (the pack
 * validator already guarantees it; this is defence in depth), and a delayed
 * probe never reuses the original context.
 */
export function selectUnitPackItemsForStep(
    pack: ReviewedUnitPack,
    step: PracticePlanStep,
    limit = step.questionCount
): UnitPackMonster[] {
    const role = roleForStep(step);
    if (role === 'review') return [];
    const matches = unitPackToMonsters(pack).filter((monster) => matchesStepRole(monster, step, role));
    // One item per content family per node so contract-carrying targets are not re-exposed.
    return selectSessionItems(matches, Math.max(1, limit));
}

function selectedNode(state: LearningRunState, nodeId: string): LearningRunNode | null {
    if (state.phase !== 'encounter' || state.selectedNodeId !== nodeId) return null;
    return state.stages
        .flatMap((stage) => stage.nodes)
        .find((node) => node.id === nodeId && node.state === 'selected') || null;
}

// --- Cross-pack measurement items (Pedagogy V3 / Q01) -------------------------

export interface CrossPackStepOptions {
    /** `undefined` (default) reads `getActiveUnitPack()`; `null` explicitly skips the active pack. */
    activePack?: ReviewedUnitPack | null;
    /** Defaults to every built-in starter chapter. An empty array disables the fallback. */
    starterPacks?: readonly ReviewedUnitPack[];
    /** Defaults to the step's `questionCount`. */
    limit?: number;
}

function starterPackList(): ReviewedUnitPack[] {
    return STARTER_UNIT_PACKS.map((meta) => meta.pack);
}

/** The family id the store will write on the answer event (same normalisation as persistence). */
function eventFamilyId(value?: string): string | undefined {
    if (!value) return undefined;
    return buildLearningEvidenceMetadata({ itemFamilyId: value }).itemFamilyId;
}

/** The step's own family (or equivalence group) first, so a due probe echoes its own target when it can. */
function matchesStepFamily(monster: UnitPackMonster, step: PracticePlanStep): boolean {
    if (step.itemFamilyId && eventFamilyId(monster.itemFamilyId) === step.itemFamilyId) return true;
    return Boolean(step.equivalenceGroup && monster.equivalenceGroup &&
        buildLearningEvidenceMetadata({ equivalenceGroup: monster.equivalenceGroup }).equivalenceGroup === step.equivalenceGroup);
}

/**
 * A delayed-probe step scheduled for one content family may, in a pack that lacks that family's
 * probe, be carried by another reviewed probe of the same objective and stage. The answer must
 * still close the scheduled probe: `buildDueRetentionProbes()` only closes a probe on an event whose
 * `itemFamilyId` equals the scheduled family, so the stand-in is tagged with the step's family
 * (and equivalence group) while keeping its own authentic context, question, options, key,
 * explanation, hint, mechanic payload, coaching, Gremlin, and reviewer status. Same-family items
 * are returned untouched.
 */
function withStepProbeLinkage(monster: UnitPackMonster, step: PracticePlanStep): UnitPackMonster {
    if (monster.assessmentRole !== 'delayed-probe' || !step.itemFamilyId) return monster;
    if (eventFamilyId(monster.itemFamilyId) === step.itemFamilyId) return monster;
    return { ...monster, itemFamilyId: step.itemFamilyId, equivalenceGroup: step.equivalenceGroup ?? monster.equivalenceGroup };
}

/**
 * Pack items for a node across packs. The active pack is searched first with exactly
 * `selectUnitPackItemsForStep`'s behaviour. Practice nodes draw from the active pack only. For
 * measurement nodes (`delayed-probe` / `transfer`) any remaining count is filled from the starter
 * library as one pool, in chapter order: same reviewed-item gate, one item per content family per
 * node across packs, the step's own family (or equivalence group) preferred anywhere in the pool,
 * never a promoted practice item.
 */
export function selectCrossPackItemsForStep(step: PracticePlanStep, options: CrossPackStepOptions = {}): UnitPackMonster[] {
    const role = roleForStep(step);
    if (role === 'review') return [];
    const limit = typeof options.limit === 'number' && Number.isFinite(options.limit)
        ? Math.max(1, Math.floor(options.limit))
        : Math.max(1, step.questionCount);
    const activePack = options.activePack === undefined ? getActiveUnitPack() : options.activePack ?? null;
    const selected = activePack ? selectUnitPackItemsForStep(activePack, step, limit) : [];
    if (role === 'practice' || selected.length >= limit) return selected.map((item) => withStepProbeLinkage(item, step));

    const seenIds = new Set(selected.map((item) => item.id));
    const seenFamilies = new Set(selected.map((item) => item.itemFamilyId));
    const seenPackIds = new Set(activePack ? [activePack.packId] : []);
    const pool: UnitPackMonster[] = [];
    (options.starterPacks ?? starterPackList()).forEach((pack) => {
        if (!pack || seenPackIds.has(pack.packId)) return;
        seenPackIds.add(pack.packId);
        pool.push(...unitPackToMonsters(pack).filter((monster) =>
            matchesStepRole(monster, step, role) && !seenIds.has(monster.id) && !seenFamilies.has(monster.itemFamilyId)));
    });
    const sameFamily = pool.filter((monster) => matchesStepFamily(monster, step));
    const otherFamily = pool.filter((monster) => !sameFamily.includes(monster));

    const chosen = [...selected];
    for (const monster of [...sameFamily, ...otherFamily]) {
        if (chosen.length >= limit) break;
        if (seenFamilies.has(monster.itemFamilyId)) continue;
        seenIds.add(monster.id);
        seenFamilies.add(monster.itemFamilyId);
        chosen.push(monster);
    }
    return chosen.map((item) => withStepProbeLinkage(item, step));
}

function packTitleFor(packId: string, activePack?: ReviewedUnitPack | null): string {
    if (activePack && activePack.packId === packId) return activePack.title;
    return getStarterPackMeta(packId)?.pack.title ?? packId;
}

/** `Lost Clockwork Library (2 reviewed items) + Harbor of Whispering Maps: … (1 reviewed item)`, in first-appearance order. */
function describePackItems(items: readonly UnitPackMonster[], activePack?: ReviewedUnitPack | null): string {
    const counts = new Map<string, number>();
    items.forEach((item) => counts.set(item.contentPackId, (counts.get(item.contentPackId) ?? 0) + 1));
    return Array.from(counts.entries())
        .map(([packId, count]) => `${packTitleFor(packId, activePack)} (${count} reviewed item${count === 1 ? '' : 's'})`)
        .join(' + ');
}

/**
 * Pack items keep their own assessment role, probe stage, and transfer distance
 * (never upgraded here). Practice items follow the node's support decision;
 * measurement items stay at zero support.
 */
function stepSupportFor(monster: UnitPackMonster, step: PracticePlanStep): 0 | 1 | 2 | 3 {
    return monster.assessmentRole === 'practice' ? step.supportLevel : 0;
}

/** Tags a question with this node's learning-run ids (and, for pack items, support level). */
function withNodeMetadata(monster: Monster, state: LearningRunState, node: LearningRunNode, supportLevel?: 0 | 1 | 2 | 3): Monster {
    return {
        ...monster,
        ...(supportLevel !== undefined ? { supportLevel } : {}),
        learningRunId: state.runId,
        learningRunNodeId: node.id,
        learningRunEncounterType: node.encounterType,
        ...(state.selectedStrategyId
            ? { learningRunStrategyId: state.selectedStrategyId }
            : {})
    };
}

export async function loadLearningRunNodeLaunch(
    state: LearningRunState,
    nodeId: string
): Promise<LearningRunNodeLaunch> {
    const node = selectedNode(state, nodeId);
    if (!node) {
        throw new Error('Learning run node is not selected or is no longer available.');
    }

    const launch = await loadPracticePlanStepLaunch(node.step);
    const pack = getActiveUnitPack();
    // Practice nodes keep drawing from the active pack only; measurement nodes may fill from the
    // starter library when the active pack (or no pack at all) lacks reviewed items (Q01).
    const packItems = roleForStep(node.step) === 'practice'
        ? (pack ? selectUnitPackItemsForStep(pack, node.step) : [])
        : selectCrossPackItemsForStep(node.step, { activePack: pack });

    // Pack items first (matching objective + role), then the standard launch fills the count.
    const packIds = new Set(packItems.map((item) => item.id));
    const fillCount = Math.max(0, node.step.questionCount - packItems.length);
    const monsters: Monster[] = packItems.length > 0
        ? [
            ...packItems.map((item) => withNodeMetadata(item, state, node, stepSupportFor(item, node.step))),
            ...launch.monsters
                .filter((monster) => !packIds.has(monster.id))
                .slice(0, fillCount)
                .map((monster) => withNodeMetadata(monster, state, node))
        ]
        : launch.monsters.map((monster) => withNodeMetadata(monster, state, node));

    if (monsters.length === 0) {
        throw new Error('Selected learning run node has no safe local questions to launch.');
    }

    return {
        monsters,
        context: [
            `Evidence Expedition: ${node.title}`,
            node.purpose,
            `Evidence boundary: ${node.evidenceBoundary}`,
            ...(packItems.length > 0
                ? [`Unit Pack: ${describePackItems(packItems, pack)}`]
                : []),
            launch.context
        ].join('\n'),
        source: launch.source,
        usedFallback: packItems.length > 0 ? false : launch.usedFallback
    };
}
