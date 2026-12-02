import type { Monster } from '@/store/gameStore';
import type { LearningEventSource } from '@/db/db';
import { loadPracticePlanStepLaunch } from './practicePlanRunner';
import type { PracticePlanStep } from './dailyPracticePlan';
import type {
    LearningRunNode,
    LearningRunState
} from './learningRunEngine';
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

function roleForStep(step: PracticePlanStep): 'practice' | 'delayed-probe' | 'transfer' | 'review' {
    if (step.assessmentRole === 'delayed-probe' || step.assessmentRole === 'transfer' || step.assessmentRole === 'practice') {
        return step.assessmentRole;
    }
    if (step.type === 'transfer') return 'transfer';
    if (step.type === 'review') return 'review';
    return 'practice';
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
    const matches = unitPackToMonsters(pack).filter((monster) => {
        if (monster.learningObjectiveId !== step.objectiveId || monster.assessmentRole !== role) return false;
        if (role === 'practice') return true;
        if (!REVIEWED_STATUSES.has(monster.reviewerStatus ?? '')) return false;
        if (role === 'delayed-probe') {
            if (monster.probeStage !== step.probeStage) return false;
            if (step.originalContextId && monster.contextId === step.originalContextId) return false;
        }
        return true;
    });
    // One item per content family per node so contract-carrying targets are not re-exposed.
    return selectSessionItems(matches, Math.max(1, limit));
}

function selectedNode(state: LearningRunState, nodeId: string): LearningRunNode | null {
    if (state.phase !== 'encounter' || state.selectedNodeId !== nodeId) return null;
    return state.stages
        .flatMap((stage) => stage.nodes)
        .find((node) => node.id === nodeId && node.state === 'selected') || null;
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
    const packItems = pack ? selectUnitPackItemsForStep(pack, node.step) : [];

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
            ...(pack && packItems.length > 0
                ? [`Unit Pack: ${pack.title} (${packItems.length} reviewed item${packItems.length === 1 ? '' : 's'})`]
                : []),
            launch.context
        ].join('\n'),
        source: launch.source,
        usedFallback: packItems.length > 0 ? false : launch.usedFallback
    };
}
