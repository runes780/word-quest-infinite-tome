import type {
    PracticePlan,
    PracticePlanStep,
    PracticePlanStepType
} from './dailyPracticePlan';
import type { EvidenceStrength } from './learningEvidenceContract';
import {
    isKnownObjectiveId,
    type LearningObjectiveId,
    type SupportLevel
} from './learningObjectives';

export const LEARNING_RUN_VERSION = 1;
export const LEARNING_RUN_STAGE_COUNT = 3;

export type LearningRunPhase =
    | 'route'
    | 'encounter'
    | 'strategy'
    | 'complete'
    | 'abandoned';

export type LearningRunEncounterType =
    | 'practice'
    | 'review'
    | 'repair'
    | 'challenge'
    | 'transfer'
    | 'checkpoint';

export type LearningRunNodeState =
    | 'future'
    | 'available'
    | 'selected'
    | 'completed'
    | 'skipped';

export type LearningRunStrategyId =
    | 'reflection-kit'
    | 'recall-compass'
    | 'spacing-map';

export interface LearningRunStrategy {
    id: LearningRunStrategyId;
    title: string;
    description: string;
    evidenceTradeoff: string;
}

export const LEARNING_RUN_STRATEGIES: Record<LearningRunStrategyId, LearningRunStrategy> = {
    'reflection-kit': {
        id: 'reflection-kit',
        title: 'Reflection Kit',
        description: 'Keep a supported repair or consolidation route available later.',
        evidenceTradeoff: 'Safer recovery stays supported evidence; it never counts as independent recall.'
    },
    'recall-compass': {
        id: 'recall-compass',
        title: 'Recall Compass',
        description: 'Open a lower-support, same-context recall route later.',
        evidenceTradeoff: 'It can create independent retrieval evidence, but one success is not mastery.'
    },
    'spacing-map': {
        id: 'spacing-map',
        title: 'Spacing Map',
        description: 'Reserve an already-due review for the final checkpoint.',
        evidenceTradeoff: 'A scheduled review is not automatically delayed-retention evidence.'
    }
};

export interface LearningRunNode {
    id: string;
    stage: number;
    slot: number;
    state: LearningRunNodeState;
    encounterType: LearningRunEncounterType;
    title: string;
    purpose: string;
    evidenceBoundary: string;
    consequence: string;
    step: PracticePlanStep;
}

export interface LearningRunStage {
    index: number;
    title: string;
    nodes: LearningRunNode[];
}

export interface LearningRunEncounterResult {
    nodeId: string;
    correct: number;
    total: number;
    hintUses: number;
    supportedAttempts: number;
    independentAttempts: number;
    delayedAttempts: number;
    transferAttempts: number;
    repairAttempts: number;
    highConfidenceErrors: number;
    evidenceStrengths?: Partial<Record<EvidenceStrength, number>>;
}

export interface LearningRunSummary {
    encountersCompleted: number;
    correct: number;
    total: number;
    hintUses: number;
    supportedAttempts: number;
    independentAttempts: number;
    delayedAttempts: number;
    transferAttempts: number;
    repairAttempts: number;
    highConfidenceErrors: number;
    nextStep: 'repair' | 'review' | 'independent-practice' | 'return-later';
    boundary: string;
}

export interface LearningRunState {
    version: typeof LEARNING_RUN_VERSION;
    runId: string;
    seed: number;
    planId: string;
    phase: LearningRunPhase;
    currentStage: number;
    stages: LearningRunStage[];
    selectedNodeId: string | null;
    selectedStrategyId: LearningRunStrategyId | null;
    strategyOfferIds: LearningRunStrategyId[];
    completedNodeIds: string[];
    results: LearningRunEncounterResult[];
    summary: LearningRunSummary | null;
    startedAt: number;
    updatedAt: number;
}

interface CreateLearningRunOptions {
    seed: number | string;
    now: number;
}

const STAGE_TITLES = ['Choose your opening', 'Adapt the route', 'Evidence checkpoint'];

function hashSeed(value: number | string): number {
    if (typeof value === 'number' && Number.isFinite(value)) return value >>> 0;
    const text = String(value);
    let hash = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
        hash ^= text.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

function seededRandom(seed: number): () => number {
    let value = seed >>> 0;
    return () => {
        value += 0x6D2B79F5;
        let next = value;
        next = Math.imul(next ^ (next >>> 15), next | 1);
        next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
        return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
    };
}

function seededShuffle<T>(items: T[], random: () => number): T[] {
    const shuffled = [...items];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
        const target = Math.floor(random() * (index + 1));
        [shuffled[index], shuffled[target]] = [shuffled[target], shuffled[index]];
    }
    return shuffled;
}

function boundedSupport(value: number): SupportLevel {
    return Math.max(0, Math.min(3, Math.round(value))) as SupportLevel;
}

function boundedInteger(value: number, minimum: number, maximum: number): number {
    if (!Number.isFinite(value)) return minimum;
    return Math.max(minimum, Math.min(maximum, Math.round(value)));
}

function safeEvidenceIdentifier(value?: string): string | undefined {
    if (!value || !/^[a-z0-9][a-z0-9_.:-]{0,159}$/i.test(value)) return undefined;
    return value;
}

function objectiveTitleFallback(objectiveId: LearningObjectiveId): string {
    return objectiveId
        .split('_')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');
}

function baseEncounterType(step: PracticePlanStep): LearningRunEncounterType {
    if (step.type === 'transfer') return 'transfer';
    if (step.type === 'review') return 'review';
    return 'practice';
}

function descriptionFor(type: LearningRunEncounterType, step: PracticePlanStep) {
    const objective = objectiveTitleFallback(step.objectiveId);
    switch (type) {
        case 'review':
            return {
                title: `Review ${objective}`,
                purpose: 'Revisit an item selected by the local review schedule.',
                evidenceBoundary: step.assessmentRole === 'delayed-probe'
                    ? 'This reviewed no-hint probe may count as delayed-retention evidence.'
                    : 'This is scheduled review; it is not automatically a delayed-retention check.',
                consequence: 'Choosing review protects a due item from being crowded out by new practice.'
            };
        case 'repair':
            return {
                title: `Repair ${objective}`,
                purpose: 'Use stronger support to investigate an error or uncertainty.',
                evidenceBoundary: 'This records supported recovery, never independent mastery.',
                consequence: 'The route keeps support now and can fade it only after later stable success.'
            };
        case 'challenge':
            return {
                title: `Recall ${objective}`,
                purpose: 'Try the same objective with less support before feedback.',
                evidenceBoundary: 'This may count as independent retrieval; one encounter is not mastery.',
                consequence: 'Success can open a later checkpoint; a miss opens supported repair.'
            };
        case 'transfer':
            return {
                title: `Transfer ${objective}`,
                purpose: 'Apply the objective in a reviewed fresh context.',
                evidenceBoundary: 'This can count as near-transfer only because the content and readiness gates already passed.',
                consequence: 'A miss returns to supported practice and is not an ability verdict.'
            };
        case 'checkpoint':
            return {
                title: `${objective} checkpoint`,
                purpose: 'End the run with a lower-support observation.',
                evidenceBoundary: 'This is an end-of-run observation, not a mastery exam.',
                consequence: 'The summary will recommend the next useful evidence instead of awarding a verdict.'
            };
        default:
            return {
                title: `Practice ${objective}`,
                purpose: 'Build the objective with visible, learner-controlled support.',
                evidenceBoundary: 'This is practice evidence; hints and high support remain explicitly supported.',
                consequence: 'Stable no-hint success can make a lower-support route available later.'
            };
    }
}

function stepForEncounter(
    source: PracticePlanStep,
    type: LearningRunEncounterType,
    id: string
): PracticePlanStep {
    const objective = objectiveTitleFallback(source.objectiveId);
    const stepType: PracticePlanStepType = type === 'review'
        ? 'review'
        : type === 'transfer'
            ? 'transfer'
            : 'practice';
    const assessmentRole = type === 'review' && source.assessmentRole === 'delayed-probe'
        ? 'delayed-probe'
        : type === 'transfer'
            ? 'transfer'
            : 'practice';
    const minimizedSource: PracticePlanStep = {
        id,
        type: stepType,
        title: `${objective} ${type}`,
        objectiveId: source.objectiveId,
        skillTag: source.objectiveId,
        estimatedMinutes: boundedInteger(source.estimatedMinutes, 1, 5),
        questionCount: boundedInteger(source.questionCount, 1, 3),
        supportLevel: boundedSupport(source.supportLevel),
        attemptKind: stepType,
        assessmentRole,
        ...(assessmentRole === 'delayed-probe' && source.probeStage
            ? {
                probeStage: source.probeStage,
                probeScheduledFor: source.probeScheduledFor,
                itemFamilyId: safeEvidenceIdentifier(source.itemFamilyId),
                equivalenceGroup: safeEvidenceIdentifier(source.equivalenceGroup),
                originalContextId: safeEvidenceIdentifier(source.originalContextId)
            }
            : {}),
        rationale: type === 'review'
            ? 'The local scheduler selected this review; its timing does not change the evidence label.'
            : type === 'transfer'
                ? 'Existing reviewed content and readiness rules made this fresh-context task eligible.'
                : 'This route changes support and sequence while keeping the evidence boundary explicit.',
        evidence: []
    };
    if (type === 'review' || type === 'transfer') {
        return minimizedSource;
    }

    const supportLevel = type === 'repair'
        ? 3
        : type === 'challenge' || type === 'checkpoint'
            ? 1
            : Math.max(2, source.supportLevel) as SupportLevel;

    return {
        ...minimizedSource,
        supportLevel: boundedSupport(supportLevel),
        rationale: type === 'repair'
            ? 'A supported route follows an error or uncertainty before support fades again.'
            : type === 'challenge'
                ? 'A lower-support same-context retrieval checks what can be recalled independently.'
                : type === 'checkpoint'
                    ? 'A final lower-support observation closes the run without claiming mastery.'
                    : minimizedSource.rationale
    };
}

function createNode(input: {
    source: PracticePlanStep;
    encounterType: LearningRunEncounterType;
    stage: number;
    slot: number;
    seed: number;
    state: LearningRunNodeState;
}): LearningRunNode {
    const id = `run_${input.seed.toString(36)}_s${input.stage}_n${input.slot}_${input.encounterType}`;
    const step = stepForEncounter(input.source, input.encounterType, id);
    return {
        id,
        stage: input.stage,
        slot: input.slot,
        state: input.state,
        encounterType: input.encounterType,
        ...descriptionFor(input.encounterType, step),
        step
    };
}

function firstByType(plan: PracticePlan, type: PracticePlanStepType): PracticePlanStep | undefined {
    return plan.steps.find((step) => step.type === type);
}

function createStages(plan: PracticePlan, seed: number): LearningRunStage[] {
    const random = seededRandom(seed);
    const steps = plan.steps;
    const practice = firstByType(plan, 'practice') || steps[0];
    const review = firstByType(plan, 'review');
    const transfer = firstByType(plan, 'transfer');
    const second = steps[1] || practice;
    const third = steps[2] || second || practice;

    const stageDefinitions: Array<Array<{ source: PracticePlanStep; type: LearningRunEncounterType }>> = [
        [
            { source: practice, type: baseEncounterType(practice) },
            { source: second, type: 'challenge' }
        ],
        [
            review
                ? { source: review, type: 'review' }
                : { source: second, type: 'practice' },
            { source: practice, type: 'challenge' }
        ],
        [
            transfer
                ? { source: transfer, type: 'transfer' }
                : { source: third, type: 'checkpoint' },
            { source: practice, type: 'practice' }
        ]
    ];

    return stageDefinitions.map((definitions, stage) => {
        const ordered = random() > 0.5 ? [...definitions].reverse() : definitions;
        return {
            index: stage,
            title: STAGE_TITLES[stage],
            nodes: ordered.map((definition, slot) => createNode({
                source: definition.source,
                encounterType: definition.type,
                stage,
                slot,
                seed,
                state: stage === 0 ? 'available' : 'future'
            }))
        };
    });
}

function hasFutureEncounter(state: LearningRunState, type: LearningRunEncounterType): boolean {
    return state.stages
        .slice(state.currentStage + 1)
        .some((stage) => stage.nodes.some((node) => node.encounterType === type));
}

function strategyOffers(state: LearningRunState): LearningRunStrategyId[] {
    const candidates: LearningRunStrategyId[] = [
        'reflection-kit',
        'recall-compass',
        ...(hasFutureEncounter(state, 'review') ? ['spacing-map' as const] : [])
    ];
    const random = seededRandom(state.seed ^ 0x9E3779B9);
    return seededShuffle(candidates, random).slice(0, 2);
}

function replaceNode(
    state: LearningRunState,
    stageIndex: number,
    slot: number,
    encounterType: LearningRunEncounterType,
    source: PracticePlanStep
): LearningRunState {
    const stage = state.stages[stageIndex];
    if (!stage) return state;
    const nodes = stage.nodes.map((node, index) => index === slot
        ? createNode({
            source,
            encounterType,
            stage: stageIndex,
            slot,
            seed: state.seed,
            state: node.state
        })
        : node);
    const stages = state.stages.map((candidate, index) => index === stageIndex
        ? { ...candidate, nodes }
        : candidate);
    return { ...state, stages };
}

function selectedOrLastStep(state: LearningRunState): PracticePlanStep {
    const selected = state.stages
        .flatMap((stage) => stage.nodes)
        .find((node) => node.id === state.selectedNodeId);
    if (selected) return selected.step;
    const completed = state.stages
        .flatMap((stage) => stage.nodes)
        .find((node) => node.id === state.completedNodeIds[state.completedNodeIds.length - 1]);
    return completed?.step || state.stages[0].nodes[0].step;
}

function adaptNextStageForResult(
    state: LearningRunState,
    result: LearningRunEncounterResult
): LearningRunState {
    const nextStage = state.currentStage + 1;
    if (nextStage >= state.stages.length) return state;
    const missed = result.correct < result.total || result.highConfidenceErrors > 0;
    if (!missed) return state;
    return replaceNode(state, nextStage, 0, 'repair', selectedOrLastStep(state));
}

function applyStrategy(state: LearningRunState, strategyId: LearningRunStrategyId): LearningRunState {
    const nextStage = Math.min(state.currentStage + 1, state.stages.length - 1);
    const finalStage = state.stages.length - 1;
    const source = selectedOrLastStep(state);

    if (strategyId === 'reflection-kit') {
        const withRepair = replaceNode(state, nextStage, 0, 'repair', source);
        return replaceNode(withRepair, finalStage, 1, 'practice', source);
    }
    if (strategyId === 'recall-compass') {
        const withRecall = replaceNode(state, nextStage, 1, 'challenge', source);
        return replaceNode(withRecall, finalStage, 1, 'checkpoint', source);
    }

    const reviewLocation = state.stages
        .flatMap((stage) => stage.nodes.map((node) => ({ stage: stage.index, node })))
        .find(({ stage, node }) => stage >= nextStage && node.encounterType === 'review');
    if (!reviewLocation) return state;
    const withoutImmediateReview = replaceNode(
        state,
        reviewLocation.stage,
        reviewLocation.node.slot,
        'challenge',
        source
    );
    return replaceNode(withoutImmediateReview, finalStage, 1, 'review', reviewLocation.node.step);
}

function openStage(state: LearningRunState, stageIndex: number): LearningRunState {
    const stages = state.stages.map((stage) => {
        if (stage.index !== stageIndex) return stage;
        return {
            ...stage,
            nodes: stage.nodes.map((node) => ({
                ...node,
                state: node.state === 'future' ? 'available' as const : node.state
            }))
        };
    });
    return {
        ...state,
        stages,
        currentStage: stageIndex,
        phase: 'route',
        selectedNodeId: null
    };
}

function summarize(results: LearningRunEncounterResult[]): LearningRunSummary {
    const totals = results.reduce((summary, result) => ({
        encountersCompleted: summary.encountersCompleted + 1,
        correct: summary.correct + result.correct,
        total: summary.total + result.total,
        hintUses: summary.hintUses + result.hintUses,
        supportedAttempts: summary.supportedAttempts + result.supportedAttempts,
        independentAttempts: summary.independentAttempts + result.independentAttempts,
        delayedAttempts: summary.delayedAttempts + result.delayedAttempts,
        transferAttempts: summary.transferAttempts + result.transferAttempts,
        repairAttempts: summary.repairAttempts + result.repairAttempts,
        highConfidenceErrors: summary.highConfidenceErrors + result.highConfidenceErrors
    }), {
        encountersCompleted: 0,
        correct: 0,
        total: 0,
        hintUses: 0,
        supportedAttempts: 0,
        independentAttempts: 0,
        delayedAttempts: 0,
        transferAttempts: 0,
        repairAttempts: 0,
        highConfidenceErrors: 0
    });

    const nextStep = totals.correct < totals.total || totals.highConfidenceErrors > 0
        ? 'repair'
        : totals.delayedAttempts > 0 || totals.transferAttempts > 0
            ? 'return-later'
            : totals.independentAttempts > 0
                ? 'review'
                : 'independent-practice';

    return {
        ...totals,
        nextStep,
        boundary: 'Run completion is gameplay progress. Mastery still requires qualified independent, delayed, and transfer evidence over time.'
    };
}

export function createLearningRun(
    plan: PracticePlan,
    options: CreateLearningRunOptions
): LearningRunState {
    if (!plan.steps.length) {
        throw new Error('Cannot create a learning run without at least one practice-plan step.');
    }
    if (plan.steps.some((step) => !isKnownObjectiveId(step.objectiveId))) {
        throw new Error('Cannot create a learning run with an unknown learning objective.');
    }
    if (!Number.isSafeInteger(options.now) || options.now < 0) {
        throw new Error('Learning run timestamps must be non-negative safe integers.');
    }
    const seed = hashSeed(options.seed);
    return {
        version: LEARNING_RUN_VERSION,
        runId: `learning_run_${seed.toString(36)}_${options.now.toString(36)}`,
        seed,
        planId: `plan_${hashSeed(plan.planId).toString(36)}`,
        phase: 'route',
        currentStage: 0,
        stages: createStages(plan, seed),
        selectedNodeId: null,
        selectedStrategyId: null,
        strategyOfferIds: [],
        completedNodeIds: [],
        results: [],
        summary: null,
        startedAt: options.now,
        updatedAt: options.now
    };
}

export function selectableLearningRunNodes(state: LearningRunState): LearningRunNode[] {
    if (state.phase !== 'route') return [];
    return state.stages[state.currentStage]?.nodes.filter((node) => node.state === 'available') || [];
}

export function selectLearningRunNode(
    state: LearningRunState,
    nodeId: string,
    now: number
): LearningRunState {
    if (state.phase !== 'route' || !Number.isSafeInteger(now) || now < 0) return state;
    const stage = state.stages[state.currentStage];
    const selected = stage?.nodes.find((node) => node.id === nodeId && node.state === 'available');
    if (!selected) return state;

    const stages = state.stages.map((candidate) => candidate.index !== state.currentStage
        ? candidate
        : {
            ...candidate,
            nodes: candidate.nodes.map((node) => ({
                ...node,
                state: node.id === nodeId ? 'selected' as const : 'skipped' as const
            }))
        });
    return {
        ...state,
        stages,
        phase: 'encounter',
        selectedNodeId: nodeId,
        updatedAt: now
    };
}

export function chooseLearningRunStrategy(
    state: LearningRunState,
    strategyId: LearningRunStrategyId,
    now: number
): LearningRunState {
    if (state.phase !== 'strategy' ||
        !state.strategyOfferIds.includes(strategyId) ||
        !Number.isSafeInteger(now) ||
        now < 0) return state;
    const withStrategy = applyStrategy({
        ...state,
        selectedStrategyId: strategyId,
        updatedAt: now
    }, strategyId);
    return openStage(withStrategy, state.currentStage + 1);
}

export function completeLearningRunEncounter(
    state: LearningRunState,
    result: Omit<LearningRunEncounterResult, 'nodeId'>,
    now: number
): LearningRunState {
    if (state.phase !== 'encounter' || !state.selectedNodeId) return state;
    if (state.completedNodeIds.includes(state.selectedNodeId)) return state;
    const countValues = [
        result.correct,
        result.hintUses,
        result.supportedAttempts,
        result.independentAttempts,
        result.delayedAttempts,
        result.transferAttempts,
        result.repairAttempts,
        result.highConfidenceErrors
    ];
    const evidenceStrengthValues = result.evidenceStrengths
        ? Object.entries(result.evidenceStrengths)
        : [];
    if (!Number.isSafeInteger(now) ||
        now < 0 ||
        !Number.isInteger(result.total) ||
        result.total < 1 ||
        countValues.some((count) => !Number.isInteger(count) || count < 0 || count > result.total) ||
        evidenceStrengthValues.some(([strength, count]) =>
            !['no-credit', 'supported', 'independent', 'delayed-independent', 'transfer-independent'].includes(strength) ||
            !Number.isInteger(count) ||
            Number(count) < 0 ||
            Number(count) > result.total
        ) ||
        evidenceStrengthValues.reduce((sum, [, count]) => sum + Number(count), 0) > result.total) {
        return state;
    }

    const nodeId = state.selectedNodeId;
    const recorded: LearningRunEncounterResult = { ...result, nodeId };
    const stages = state.stages.map((stage) => ({
        ...stage,
        nodes: stage.nodes.map((node) => node.id === nodeId
            ? { ...node, state: 'completed' as const }
            : node)
    }));
    let next: LearningRunState = {
        ...state,
        stages,
        selectedNodeId: null,
        completedNodeIds: [...state.completedNodeIds, nodeId],
        results: [...state.results, recorded],
        updatedAt: now
    };
    next = adaptNextStageForResult(next, recorded);

    if (next.completedNodeIds.length >= LEARNING_RUN_STAGE_COUNT) {
        return {
            ...next,
            phase: 'complete',
            summary: summarize(next.results)
        };
    }
    if (next.completedNodeIds.length === 1) {
        return {
            ...next,
            phase: 'strategy',
            strategyOfferIds: strategyOffers(next)
        };
    }
    return openStage(next, next.currentStage + 1);
}

export function abandonLearningRun(state: LearningRunState, now: number): LearningRunState {
    if (state.phase === 'complete' || !Number.isSafeInteger(now) || now < 0) return state;
    return {
        ...state,
        stages: state.stages.map((stage) => ({
            ...stage,
            nodes: stage.nodes.map((node) =>
                node.state === 'selected' ? { ...node, state: 'skipped' as const } : node
            )
        })),
        phase: 'abandoned',
        selectedNodeId: null,
        updatedAt: now
    };
}

export function learningRunProgress(state: LearningRunState): {
    completed: number;
    total: number;
    estimatedMinutes: number;
} {
    const chosenOrAvailable = state.stages.map((stage) =>
        stage.nodes.find((node) => node.state === 'completed' || node.state === 'selected')
        || stage.nodes[0]
    );
    return {
        completed: state.completedNodeIds.length,
        total: LEARNING_RUN_STAGE_COUNT,
        estimatedMinutes: chosenOrAvailable.reduce((sum, node) => sum + node.step.estimatedMinutes, 0)
    };
}

export function isLearningRunState(value: unknown): value is LearningRunState {
    if (!value || typeof value !== 'object') return false;
    const candidate = value as Partial<LearningRunState>;
    if (candidate.version !== LEARNING_RUN_VERSION) return false;
    if (typeof candidate.runId !== 'string' ||
        !/^learning_run_[a-z0-9]+_[a-z0-9]+$/.test(candidate.runId) ||
        typeof candidate.planId !== 'string' ||
        !/^plan_[a-z0-9]+$/.test(candidate.planId)) return false;
    if (!Number.isInteger(candidate.seed) ||
        Number(candidate.seed) < 0 ||
        Number(candidate.seed) > 0xFFFFFFFF ||
        !Number.isSafeInteger(candidate.startedAt) ||
        Number(candidate.startedAt) < 0 ||
        !Number.isSafeInteger(candidate.updatedAt) ||
        Number(candidate.updatedAt) < Number(candidate.startedAt) ||
        !candidate.runId.startsWith(`learning_run_${Number(candidate.seed).toString(36)}_`)) {
        return false;
    }
    if (!['route', 'encounter', 'strategy', 'complete', 'abandoned'].includes(String(candidate.phase))) {
        return false;
    }
    if (!Number.isInteger(candidate.currentStage) || Number(candidate.currentStage) < 0 || Number(candidate.currentStage) >= LEARNING_RUN_STAGE_COUNT) {
        return false;
    }
    if (!Array.isArray(candidate.stages) || candidate.stages.length !== LEARNING_RUN_STAGE_COUNT) return false;
    if (candidate.stages.some((stage, stageIndex) =>
        !stage ||
        stage.index !== stageIndex ||
        !Array.isArray(stage.nodes) ||
        stage.nodes.length !== 2 ||
        stage.nodes.some((node, slot) =>
            !node ||
            typeof node.id !== 'string' ||
            node.id !== `run_${Number(candidate.seed).toString(36)}_s${stageIndex}_n${slot}_${node.encounterType}` ||
            node.stage !== stageIndex ||
            node.slot !== slot ||
            !['future', 'available', 'selected', 'completed', 'skipped'].includes(String(node.state)) ||
            !['practice', 'review', 'repair', 'challenge', 'transfer', 'checkpoint'].includes(String(node.encounterType)) ||
            typeof node.title !== 'string' ||
            node.title.length < 1 ||
            node.title.length > 160 ||
            typeof node.purpose !== 'string' ||
            node.purpose.length < 1 ||
            node.purpose.length > 320 ||
            typeof node.evidenceBoundary !== 'string' ||
            node.evidenceBoundary.length < 1 ||
            node.evidenceBoundary.length > 320 ||
            typeof node.consequence !== 'string' ||
            node.consequence.length < 1 ||
            node.consequence.length > 320 ||
            !node.step ||
            typeof node.step.id !== 'string' ||
            node.step.id !== node.id ||
            !isKnownObjectiveId(node.step.objectiveId) ||
            node.step.skillTag !== node.step.objectiveId ||
            !['practice', 'review', 'transfer'].includes(String(node.step.type)) ||
            !['diagnostic', 'practice', 'review', 'transfer'].includes(String(node.step.attemptKind)) ||
            !['instruction', 'practice', 'immediate-repair', 'delayed-probe', 'transfer'].includes(String(node.step.assessmentRole)) ||
            !Number.isInteger(node.step.supportLevel) ||
            node.step.supportLevel < 0 ||
            node.step.supportLevel > 3 ||
            !Number.isInteger(node.step.questionCount) ||
            node.step.questionCount < 1 ||
            node.step.questionCount > 3 ||
            typeof node.step.title !== 'string' ||
            node.step.title.length > 160 ||
            typeof node.step.rationale !== 'string' ||
            node.step.rationale.length > 320 ||
            !Array.isArray(node.step.evidence) ||
            node.step.evidence.length !== 0 ||
            !Number.isFinite(node.step.estimatedMinutes) ||
            Number(node.step.estimatedMinutes) < 1 ||
            Number(node.step.estimatedMinutes) > 5 ||
            [node.step.itemFamilyId, node.step.equivalenceGroup, node.step.originalContextId]
                .some((identifier) => identifier !== undefined && safeEvidenceIdentifier(identifier) !== identifier)
        )
    )) return false;
    if (!Array.isArray(candidate.completedNodeIds) || !Array.isArray(candidate.results)) return false;
    if (!Array.isArray(candidate.strategyOfferIds)) return false;
    const nodes = candidate.stages.flatMap((stage) => stage.nodes);
    const nodeIds = new Set(nodes.map((node) => node.id));
    if (nodeIds.size !== nodes.length) return false;
    if (new Set(candidate.completedNodeIds).size !== candidate.completedNodeIds.length) return false;
    if (candidate.completedNodeIds.some((nodeId) =>
        !nodeIds.has(nodeId) || nodes.find((node) => node.id === nodeId)?.state !== 'completed'
    )) return false;
    if (candidate.results.length !== candidate.completedNodeIds.length) return false;
    if (candidate.results.some((result, index) =>
        !result ||
        result.nodeId !== candidate.completedNodeIds?.[index] ||
        !Number.isInteger(result.total) ||
        result.total < 1 ||
        !Number.isInteger(result.correct) ||
        result.correct < 0 ||
        result.correct > result.total ||
        [
            result.hintUses,
            result.supportedAttempts,
            result.independentAttempts,
            result.delayedAttempts,
            result.transferAttempts,
            result.repairAttempts,
            result.highConfidenceErrors
        ].some((count) => !Number.isInteger(count) || count < 0 || count > result.total) ||
        (result.evidenceStrengths
            ? Object.entries(result.evidenceStrengths).some(([strength, count]) =>
                !['no-credit', 'supported', 'independent', 'delayed-independent', 'transfer-independent'].includes(strength) ||
                !Number.isInteger(count) ||
                Number(count) < 0 ||
                Number(count) > result.total
            ) ||
            Object.values(result.evidenceStrengths).reduce((sum, count) => sum + Number(count), 0) > result.total
            : false)
    )) return false;
    if (new Set(candidate.strategyOfferIds).size !== candidate.strategyOfferIds.length ||
        candidate.strategyOfferIds.length > 2 ||
        candidate.strategyOfferIds.some((strategyId) =>
            !['reflection-kit', 'recall-compass', 'spacing-map'].includes(String(strategyId))
        )) return false;
    if (candidate.selectedStrategyId !== null &&
        !['reflection-kit', 'recall-compass', 'spacing-map'].includes(String(candidate.selectedStrategyId))) {
        return false;
    }
    if (candidate.selectedStrategyId && !candidate.strategyOfferIds.includes(candidate.selectedStrategyId)) {
        return false;
    }
    const selectedNodes = nodes.filter((node) => node.state === 'selected');
    if (candidate.phase === 'encounter') {
        if (typeof candidate.selectedNodeId !== 'string' ||
            selectedNodes.length !== 1 ||
            selectedNodes[0].id !== candidate.selectedNodeId ||
            selectedNodes[0].stage !== candidate.currentStage) {
            return false;
        }
    } else if (candidate.selectedNodeId !== null || selectedNodes.length > 0) {
        return false;
    }
    const hasStates = (stageIndex: number, expected: LearningRunNodeState[]) => {
        const actual = candidate.stages?.[stageIndex]?.nodes.map((node) => node.state).sort() || [];
        return actual.length === expected.length &&
            actual.every((state, index) => state === [...expected].sort()[index]);
    };
    const priorStagesAreClosed = (beforeStage: number) =>
        Array.from({ length: beforeStage }, (_, index) => index)
            .every((stageIndex) => hasStates(stageIndex, ['completed', 'skipped']));
    const futureStagesAreLocked = (afterStage: number) =>
        Array.from(
            { length: LEARNING_RUN_STAGE_COUNT - afterStage - 1 },
            (_, index) => afterStage + index + 1
        ).every((stageIndex) => hasStates(stageIndex, ['future', 'future']));
    if (candidate.completedNodeIds.some((nodeId, stageIndex) =>
        nodes.find((node) => node.id === nodeId)?.stage !== stageIndex
    )) return false;
    if (candidate.phase === 'route' &&
        (candidate.completedNodeIds.length !== candidate.currentStage ||
            !priorStagesAreClosed(candidate.currentStage) ||
            !hasStates(candidate.currentStage, ['available', 'available']) ||
            !futureStagesAreLocked(candidate.currentStage))) {
        return false;
    }
    if (candidate.phase === 'encounter' &&
        (candidate.completedNodeIds.length !== candidate.currentStage ||
            !priorStagesAreClosed(candidate.currentStage) ||
            !hasStates(candidate.currentStage, ['selected', 'skipped']) ||
            !futureStagesAreLocked(candidate.currentStage))) {
        return false;
    }
    if (candidate.phase === 'strategy' &&
        (candidate.currentStage !== 0 ||
            candidate.completedNodeIds.length !== 1 ||
            candidate.strategyOfferIds.length !== 2 ||
            candidate.selectedStrategyId !== null ||
            !hasStates(0, ['completed', 'skipped']) ||
            !futureStagesAreLocked(0))) {
        return false;
    }
    if ((candidate.phase === 'route' || candidate.phase === 'encounter') &&
        candidate.currentStage === 0 &&
        (candidate.strategyOfferIds.length !== 0 || candidate.selectedStrategyId !== null)) {
        return false;
    }
    if ((candidate.phase === 'route' || candidate.phase === 'encounter') &&
        Number(candidate.currentStage) > 0 &&
        (candidate.strategyOfferIds.length !== 2 || candidate.selectedStrategyId === null)) {
        return false;
    }
    if (candidate.phase === 'complete' &&
        (candidate.currentStage !== LEARNING_RUN_STAGE_COUNT - 1 ||
            candidate.completedNodeIds.length !== LEARNING_RUN_STAGE_COUNT ||
            candidate.strategyOfferIds.length !== 2 ||
            candidate.selectedStrategyId === null ||
            !candidate.summary ||
            candidate.stages.some((_, stageIndex) => !hasStates(stageIndex, ['completed', 'skipped'])))) {
        return false;
    }
    if (candidate.phase !== 'complete' && candidate.summary !== null) return false;
    if (candidate.phase === 'complete') {
        const expected = summarize(candidate.results);
        if (Object.entries(expected).some(([key, expectedValue]) =>
            candidate.summary?.[key as keyof LearningRunSummary] !== expectedValue
        )) return false;
    }
    return true;
}
