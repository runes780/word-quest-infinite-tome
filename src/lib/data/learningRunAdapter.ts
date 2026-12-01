import type { Monster } from '@/store/gameStore';
import type { LearningEventSource } from '@/db/db';
import { loadPracticePlanStepLaunch } from './practicePlanRunner';
import type {
    LearningRunNode,
    LearningRunState
} from './learningRunEngine';

export interface LearningRunNodeLaunch {
    monsters: Monster[];
    context: string;
    source: LearningEventSource;
    usedFallback: boolean;
}

function selectedNode(state: LearningRunState, nodeId: string): LearningRunNode | null {
    if (state.phase !== 'encounter' || state.selectedNodeId !== nodeId) return null;
    return state.stages
        .flatMap((stage) => stage.nodes)
        .find((node) => node.id === nodeId && node.state === 'selected') || null;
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
    if (launch.monsters.length === 0) {
        throw new Error('Selected learning run node has no safe local questions to launch.');
    }
    const learningRunMetadata = {
        learningRunId: state.runId,
        learningRunNodeId: node.id,
        learningRunEncounterType: node.encounterType,
        ...(state.selectedStrategyId
            ? { learningRunStrategyId: state.selectedStrategyId }
            : {})
    };

    return {
        ...launch,
        monsters: launch.monsters.map((monster) => ({
            ...monster,
            ...learningRunMetadata
        })),
        context: [
            `Evidence Expedition: ${node.title}`,
            node.purpose,
            `Evidence boundary: ${node.evidenceBoundary}`,
            launch.context
        ].join('\n')
    };
}
